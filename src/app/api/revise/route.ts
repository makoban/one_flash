/**
 * API Route: POST /api/revise
 *
 * 修正指示を受け取ってHTMLを更新する。
 *
 * 処理フロー:
 *   1. revision_token で対象サイトを特定
 *   2. 無料修正回数チェック（上限到達なら 403 で案内を返す）
 *   3. R2 から現在の HTML を取得
 *   4. GPT-6.2 Sol でHTML修正
 *   5. R2 の HTML を上書き保存
 *   6. DB の revision_count をインクリメント
 *   7. 修正完了メール送信
 */

import { NextRequest, NextResponse } from "next/server";
import { generateSiteText } from "@/lib/openai";
import { attachGeneratedImage, separateGeneratedImage } from "@/lib/generated-site-image";
import { uploadSiteHTML, getSiteHTML, getSitePublicUrl } from "@/lib/r2";
import { query, getSiteByRevisionToken } from "@/lib/db";
import { sendRevisionCompletionEmail } from "@/lib/email";
import { buildRefinerPrompt, parseRefinerResponse, validateRevisionInstruction } from "@/prompts/refiner";
import { buildFeasibilityPrompt, parseFeasibilityResponse } from "@/prompts/feasibility";
import { notifyCustomerError } from "@/lib/slack";

// ---------------------------------------------------------------------------
// 定数
// ---------------------------------------------------------------------------

/** 無料修正可能な最大回数 */
const FREE_REVISION_LIMIT = 5;

// ---------------------------------------------------------------------------
// ハンドラー
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const body = (await request.json()) as {
      token: string;
      instruction: string;
    };

    const { token, instruction } = body;

    // --- 入力バリデーション ---
    if (!token || token.trim().length === 0) {
      return NextResponse.json(
        { error: "修正用トークンが必要です" },
        { status: 400 }
      );
    }

    const validation = validateRevisionInstruction(instruction);
    if (!validation.isValid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // --- DBでサイト情報を取得 ---
    const { site, expired } = await getSiteByRevisionToken(token);

    if (!site) {
      return NextResponse.json(
        { error: "無効な修正用トークンです" },
        { status: 404 }
      );
    }

    if (expired) {
      return NextResponse.json(
        { error: "修正用トークンの有効期限が切れています。新しいトークンが必要な場合はお問い合わせください。" },
        { status: 410 }
      );
    }

    // --- 無料修正回数チェック ---
    const remainingFreeRevisions = Math.max(
      0,
      FREE_REVISION_LIMIT - site.revision_count
    );

    if (remainingFreeRevisions === 0) {
      // 無料修正の上限に達した場合の案内（有料修正フローは未提供）
      return NextResponse.json(
        {
          limitReached: true,
          message: `無料修正の上限（${FREE_REVISION_LIMIT}回）に達しました。追加の修正をご希望の場合はお問い合わせください。`,
        },
        { status: 403 }
      );
    }

    // --- 実行可能性チェック + R2 から現在の HTML を取得（並列実行） ---
    const feasibilityPrompt = buildFeasibilityPrompt(instruction);
    const [feasibilityResult, currentHtml] = await Promise.all([
      generateSiteText(feasibilityPrompt, "json"),
      getSiteHTML(site.subdomain),
    ]);

    let warnings: string[] = [];
    try {
      const feasibility = parseFeasibilityResponse(feasibilityResult);
      warnings = feasibility.warnings;
      if (warnings.length > 0) {
        console.log("[revise] Feasibility warnings:", warnings);
      }
    } catch (e) {
      console.warn("[revise] Feasibility check parse error, continuing:", e);
    }

    if (!currentHtml) {
      return NextResponse.json(
        { error: "サイトのHTMLが見つかりません" },
        { status: 404 }
      );
    }

    // --- GPT-6.2 Sol でHTML修正（リトライ最大3回） ---
    const current = separateGeneratedImage(currentHtml);
    let refinedHtml = "";

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const refinerPrompt = buildRefinerPrompt(current.html, instruction);
        const rawHtml = await generateSiteText(refinerPrompt, "html");

        refinedHtml = parseRefinerResponse(rawHtml);
        break; // 成功
      } catch (error) {
        console.warn(`[revise] Refinement attempt ${attempt} failed:`, error);
        if (attempt === 3) {
          await notifyCustomerError("revise", "修正OpenAI全リトライ失敗", {
            subdomain: site.subdomain, siteName: site.site_name ?? "",
            error: error instanceof Error ? error.message : String(error),
          });
          return NextResponse.json(
            { error: "修正処理に失敗しました。もう一度お試しください。" },
            { status: 500 }
          );
        }
      }
    }

    // --- R2 に上書き保存 ---
    await uploadSiteHTML(site.subdomain, attachGeneratedImage(refinedHtml, current.image));

    // --- DB の revision_count をインクリメント ---
    const newRevisionCount = site.revision_count + 1;
    await query(
      "UPDATE opf_sites SET revision_count = $1, updated_at = NOW() WHERE id = $2",
      [newRevisionCount, site.id]
    );

    // --- 修正完了メール送信 ---
    const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const workerUrl = process.env.WORKER_URL ?? "";
    const publicUrl = workerUrl
      ? `${workerUrl}/s/${site.subdomain}`
      : getSitePublicUrl(site.subdomain);
    const revisionUrl = `${appUrl}/revise?token=${site.revision_token}`;
    const newRemainingFreeRevisions = Math.max(
      0,
      FREE_REVISION_LIMIT - newRevisionCount
    );

    // opf_users からメールアドレスを取得
    const userResult = await query<{ email: string }>(
      "SELECT email FROM opf_users WHERE id = $1",
      [site.user_id]
    );
    const userEmail = userResult.rows[0]?.email;

    if (userEmail) {
      await sendRevisionCompletionEmail({
        to: userEmail,
        siteName: site.site_name ?? "",
        publicUrl,
        revisionUrl,
      });
    }

    return NextResponse.json(
      {
        success: true,
        publicUrl,
        freeRevisionsRemaining: newRemainingFreeRevisions,
        warnings,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("[revise] Error:", error);
    await notifyCustomerError("revise", "修正API致命的エラー", {
      error: error instanceof Error ? error.message : String(error),
    });
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
