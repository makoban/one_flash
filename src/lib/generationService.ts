/**
 * サイトHTML生成サービス
 *
 * /api/generate（同期）と /api/generate-job（非同期ジョブ）の両方から
 * 呼ばれる共通の生成ロジック。元は /api/generate ルート内にあったものを
 * ほぼそのまま移設したもの（挙動は同一）。
 *
 * 流れ: モデレーション + 実行可能性チェック（並列）→ HTML生成
 *       （GPT-6.2 Solで構成を選択し、入力情報を固定のレスポンシブ部品で出力）
 */

import { generateHeroImage, generateSiteText, OpenAIRequestError, SITE_TEXT_MODEL } from "@/lib/openai";
import { readSitePlan, type SitePlan } from "@/lib/site-content";
import { issueCheckoutProof } from "@/lib/checkout-proof";
import { checkoutDetails } from "@/lib/checkout-details";
import { renderSite } from "@/lib/site-renderer";
import { buildModerationPrompt, parseModerationResponse } from "@/prompts/moderation";
import { buildGeneratorPrompt } from "@/prompts/generator";
import { buildFeasibilityPrompt, parseFeasibilityResponse } from "@/prompts/feasibility";
import { notifyCustomerError } from "@/lib/slack";
import type { SiteFormData } from "@/lib/site-form";
import type { ModerationResponse } from "@/prompts/moderation";

const RETRY_DELAYS_MS = [1000];

/** リトライしても回復しない失敗時にユーザーへ返す汎用メッセージ（詳細はログ/Slack通知に残る） */
export const GENERATION_FATAL_MESSAGE =
  "生成処理でエラーが発生しました。お手数ですが、少し時間を置いてもう一度お試しください。";

/** 混雑等のリトライ可能な失敗時にユーザーへ返すメッセージ */
export const GENERATION_BUSY_MESSAGE =
  "AI生成サービスが混み合っています。自動再試行しても完了できませんでした。入力内容は保持されていますので、少し時間を置いて再試行してください。";

export interface GenerationResult {
  html: string;
  checkoutProof?: string;
  moderation: ModerationResponse;
  warnings: string[];
  meta: {
    generationModel: string;
    templateFallback: boolean;
    fallbackReason?: string;
  };
}

/** モデレーション却下など、リトライ不要でユーザーに理由を伝えるべき失敗 */
export class GenerationRejectedError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GenerationRejectedError";
    this.status = status;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function isRetryableGenerationError(error: unknown): boolean {
  if (error instanceof OpenAIRequestError) {
    return error.status >= 500 || (error.status === 429 &&
      !["credit_balance_exhausted", "insufficient_quota", "billing_hard_limit_reached"].includes(error.code ?? ""));
  }
  return error instanceof Error && (
    ["AbortError", "TimeoutError"].includes(error.name) ||
    /fetch failed|response was incomplete|Site plan did not contain/i.test(error.message)
  );
}

/** formData の必須フィールドを検証し、問題があればエラーメッセージを返す */
export function validateGenerationInput(formData: SiteFormData | undefined): string | null {
  if (!formData) {
    return "formData is required";
  }
  // フィールドの存在チェック（email/subdomainはadminモードでは空の場合がある）
  const requiredFields: (keyof SiteFormData)[] = [
    "siteName",
    "catchphrase",
    "description",
    "contactInfo",
    "colorTheme",
  ];
  for (const field of requiredFields) {
    if (typeof formData[field] !== "string" || !formData[field].trim() || formData[field].length > 8000) {
      return `formData.${field} is required`;
    }
  }
  return null;
}

async function withGenerationRetry<T>(label: string, operation: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await operation();
    } catch (error) {
      if (!isRetryableGenerationError(error)) throw error;
      console.warn(`[generate] ${label} transient error:`, getErrorMessage(error));
      await sleep(delay);
    }
  }
  return operation();
}

/**
 * サイトHTMLを生成する。
 *
 * @throws GenerationRejectedError モデレーション却下（ユーザーにそのまま見せる日本語メッセージ）
 * @throws Error その他の失敗（isRetryableGenerationError で分類する）
 */
export async function runGeneration(
  formData: SiteFormData,
  instruction?: string
): Promise<GenerationResult> {
  // --- Step 1: コンテンツモデレーション + 実行可能性チェック（並列実行） ---
  console.log("[generate] Running moderation & feasibility check for:", formData.siteName);
  const moderationPrompt = buildModerationPrompt(formData);
  const feasibilityPrompt = buildFeasibilityPrompt(
    `サイト名: ${formData.siteName}\nキャッチコピー: ${formData.catchphrase}\n説明: ${formData.description}\n連絡先: ${formData.contactInfo}`,
    true
  );

  const [moderation, warnings] = await Promise.all([
    withGenerationRetry("moderation", async () =>
      parseModerationResponse(await generateSiteText(moderationPrompt, "json"))
    ),
    withGenerationRetry("feasibility", async () =>
      parseFeasibilityResponse(await generateSiteText(feasibilityPrompt, "json")).warnings
    ).catch((error): string[] => {
      console.warn("[generate] Feasibility check unavailable:", getErrorMessage(error));
      return [];
    }),
  ]);

  if (!moderation.isSafe) {
    throw new GenerationRejectedError(`入力内容の確認で、生成を止めました。理由: ${moderation.reason}`, 422);
  }

  // Generate the cover once per request, after moderation approves the content.
  const cover = generateHeroImage(formData).catch((error) => {
    console.warn("[generate] Optional cover image unavailable:", getErrorMessage(error));
    return undefined;
  });
  const userNotes = instruction?.trim().slice(0, 500);
  let plan: SitePlan | undefined;
  let generationFallbackReason: string | undefined;
  try {
    plan = await withGenerationRetry("site plan", async () =>
      readSitePlan(await generateSiteText(buildGeneratorPrompt(formData, userNotes), "json"))
    );
  } catch (error) {
    generationFallbackReason = getErrorMessage(error);
    await notifyCustomerError("generate", "OpenAIでページ構成取得失敗・既定構成で表示", {
      siteName: formData.siteName, subdomain: formData.subdomain, error: generationFallbackReason,
    }).catch(() => undefined);
    warnings.push("AIによる構成の調整が完了しなかったため、入力内容を既定の構成で表示しています。");
  }
  const image = await cover;
  if (!image) warnings.push("イメージ画像を作成できなかったため、文章とデザインで表示しています。");
  const html = renderSite(formData, { plan, cover: image });
  const generationModel = plan ? SITE_TEXT_MODEL : "template";
  console.log(`[generate] Site rendered with ${generationModel}; HTML length:`, html.length);

  const details = checkoutDetails(formData, undefined, undefined);
  return {
    html,
    checkoutProof: details ? issueCheckoutProof(details.formData, html) : undefined,
    moderation,
    warnings,
    meta: {
      generationModel,
      templateFallback: !plan,
      fallbackReason: generationFallbackReason,
    },
  };
}
