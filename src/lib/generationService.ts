/**
 * サイトHTML生成サービス
 *
 * /api/generate（同期）と /api/generate-job（非同期ジョブ）の両方から
 * 呼ばれる共通の生成ロジック。元は /api/generate ルート内にあったものを
 * ほぼそのまま移設したもの（挙動は同一）。
 *
 * 流れ: モデレーション + 実行可能性チェック（並列）→ HTML生成
 *       （GPT-6.2 Solと生成画像。必要に応じてテンプレートへ切り替え）
 *       → 日本語テキスト品質チェック＆修正
 */

import { generateHeroImage, generateSiteText, OpenAIRequestError, SITE_TEXT_MODEL } from "@/lib/openai";
import { attachGeneratedImage, HERO_SLOT } from "@/lib/generated-site-image";
import { buildModerationPrompt, parseModerationResponse } from "@/prompts/moderation";
import { buildGeneratorPrompt, parseGeneratorResponse } from "@/prompts/generator";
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
    /fetch failed|response was incomplete|Generated HTML does not contain/i.test(error.message)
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
    throw new GenerationRejectedError(`コンテンツモデレーション: ${moderation.reason}`, 422);
  }

  // Generate the cover once per request, after moderation approves the content.
  const cover = generateHeroImage(formData).catch((error) => {
    console.warn("[generate] Optional cover image unavailable:", getErrorMessage(error));
    return undefined;
  });
  const userNotes = instruction?.trim().slice(0, 500);
  const generatorPrompt = [
    buildGeneratorPrompt(formData),
    "## Cover image",
    `Place the exact marker ${HERO_SLOT} within the top hero. Use a two-column layout on wide screens and a single-column layout on phones. The system inserts a responsive editorial photograph there. Do not invent image URLs. The layout must still work with the marker removed. Favor readable typography, generous whitespace and understated colors that frame the photograph. Keep contact actions and the layout legible at 320px.`,
    userNotes ? `## お客さまからの修正指示\n${userNotes}` : "",
  ].join("\n\n");

  let html: string;
  let usedTemplateFallback = false;
  let generationFallbackReason: string | undefined;
  try {
    html = await withGenerationRetry("generation", async () =>
      parseGeneratorResponse(await generateSiteText(generatorPrompt, "html"))
    );
  } catch (error) {
    generationFallbackReason = getErrorMessage(error);
    await notifyCustomerError("generate", "OpenAIのHTML生成失敗・テンプレート使用", {
      siteName: formData.siteName, subdomain: formData.subdomain, error: generationFallbackReason,
    }).catch(() => undefined);
    html = buildFallbackHtml(formData);
    usedTemplateFallback = true;
    warnings.push("AIのレイアウト生成が完了しなかったため、代替デザインで表示しています。");
  }
  const image = await cover;
  if (!image) warnings.push("イメージ画像を作成できなかったため、文章とデザインで表示しています。");
  const generationModelName = usedTemplateFallback ? "template" : SITE_TEXT_MODEL;
  html = attachGeneratedImage(postProcessHtml(html, formData), image);
  console.log(
    `[generate] HTML ${usedTemplateFallback ? "template fallback" : "generated"}, model: ${generationModelName || "template"}, length:`,
    html.length
  );

  return {
    html,
    moderation,
    warnings,
    meta: {
      generationModel: generationModelName || "template",
      templateFallback: usedTemplateFallback,
      fallbackReason: generationFallbackReason,
    },
  };
}

// ---------------------------------------------------------------------------
// 日本語テキスト品質チェック＆自動修正
// ---------------------------------------------------------------------------

function postProcessHtml(html: string, formData: SiteFormData): string {
  let result = html;

  // 1. lang="ja" が設定されていなければ追加
  if (/<html(?:\s[^>]*)?>/.test(result) && !result.includes('lang="ja"')) {
    result = result.replace(/<html(\s?)/, '<html lang="ja"$1');
  }

  // 2. overflow-wrap: break-word が body に設定されていなければ style に追加
  if (!result.includes("overflow-wrap") && !result.includes("word-wrap")) {
    result = result.replace(
      "</head>",
      `<style>body{overflow-wrap:break-word;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}</style>\n</head>`
    );
  }

  // 4. word-break: break-all を overflow-wrap: break-word に置換（日本語テキスト破壊を防止）
  result = result.replace(/word-break\s*:\s*break-all/g, "overflow-wrap: break-word");

  // 5. lucide.createIcons() が呼ばれていなければ body 閉じタグ前に追加
  if (!result.includes("lucide.createIcons") && result.includes("data-lucide")) {
    result = result.replace(
      "</body>",
      `<script>lucide.createIcons();</script>\n</body>`
    );
  }

  // 6. 不正な HTML エンティティの修正（日本語テキストで発生しやすい）
  result = result.replace(/&amp;(?=#|[a-zA-Z])/g, "&");

  // 7. Q4（連絡先）に予約サイトなどのURLがある場合は、AI生成結果のブレに関係なくCTAとして残す
  result = ensureContactUrlCta(result, formData.contactInfo);

  return result;
}

// ---------------------------------------------------------------------------
// 連絡先URLの確実なCTA化
// ---------------------------------------------------------------------------

const CONTACT_URL_CTA_MARKER = "<!-- OPF_CONTACT_URL_CTA -->";

function ensureContactUrlCta(html: string, contactInfo: string): string {
  const urls = extractContactUrls(contactInfo);
  if (urls.length === 0 || html.includes(CONTACT_URL_CTA_MARKER)) {
    return html;
  }

  const allUrlsAlreadyLinked = urls.every((url) =>
    html.includes(`href="${url}"`) || html.includes(`href='${url}'`)
  );
  if (allUrlsAlreadyLinked) {
    return html;
  }

  const isReservation = /予約|reserve|reservation|booking/i.test(contactInfo);
  const label = isReservation ? "予約サイトはこちら" : "お問い合わせはこちら";
  const links = urls
    .map((url, index) => {
      const displayLabel = urls.length === 1 ? label : `${label} ${index + 1}`;
      return `<a href="${escapeAttribute(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;justify-content:center;gap:0.5rem;min-height:44px;padding:0.875rem 1.25rem;border-radius:9999px;background:#2563eb;color:#fff;font-weight:700;text-decoration:none;box-shadow:0 10px 24px rgba(37,99,235,0.22);">${escapeHtml(displayLabel)} <span aria-hidden="true">&#8599;</span></a>`;
    })
    .join("\n");

  const ctaBlock = `
${CONTACT_URL_CTA_MARKER}
<div data-opf-contact-url-cta="true" style="margin-top:1.5rem;text-align:center;">
${links}
</div>`;

  const contactSectionPattern = /(<section\b(?=[^>]*\bid=["'][^"']*contact[^"']*["'])[^>]*>[\s\S]*?)(<\/section>)/i;
  if (contactSectionPattern.test(html)) {
    return html.replace(contactSectionPattern, `$1${ctaBlock}\n$2`);
  }

  if (html.includes("</body>")) {
    return html.replace("</body>", `${ctaBlock}\n</body>`);
  }

  return `${html}${ctaBlock}`;
}

function extractContactUrls(text: string): string[] {
  const candidates: string[] = [];
  const urlMatches = text.match(/https?:\/\/[^\s<>"'`]+|www\.[^\s<>"'`]+/gi) ?? [];
  candidates.push(...urlMatches);

  const bareDomainPattern = /(^|[\s（(])((?:[a-z0-9-]+\.)+(?:co\.jp|or\.jp|ne\.jp|com|net|jp|org|info|shop|site|tokyo|clinic)(?:\/[^\s<>"'`）)]*)?)/gi;
  for (const match of text.matchAll(bareDomainPattern)) {
    if (match[2]) candidates.push(match[2]);
  }

  const normalized = candidates
    .map(normalizeContactUrl)
    .filter((url): url is string => Boolean(url));

  return Array.from(new Set(normalized));
}

function normalizeContactUrl(candidate: string): string | null {
  const stripped = candidate
    .trim()
    .replace(/[、。，．,.;:!?！？）)\]】」』>]+$/g, "");
  if (!stripped) return null;

  const withScheme = /^https?:\/\//i.test(stripped) ? stripped : `https://${stripped}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

// ---------------------------------------------------------------------------
// フォールバックHTMLテンプレート（OpenAI 全リトライ失敗時）
// ---------------------------------------------------------------------------

function getBaseThemeCategory(theme: string): "light" | "colorful" | "dark" {
  if (["royal-navy", "dark-dining", "trust-blue", "executive"].includes(theme)) return "dark";
  if (["bloom-pink", "sunset-cafe", "pop-school", "free-wave"].includes(theme)) return "colorful";
  return "light"; // clean-light, soft-blossom, modern-minimal, blueprint
}

function buildFallbackHtml(formData: SiteFormData): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const theme = formData.colorTheme ?? "clean-light";
  const category = getBaseThemeCategory(theme);
  const colors = category === "dark"
    ? { bg: "#F8FAFC", accent: "#1E40AF", text: "#1E293B" }
    : category === "colorful"
    ? { bg: "#FFF8F0", accent: "#FF6B35", text: "#333" }
    : { bg: "#FFFFFF", accent: "#6366F1", text: "#374151" };

  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(formData.siteName)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif;color:${colors.text};background:${colors.bg};overflow-wrap:break-word;overflow-x:hidden}
.hero{text-align:center;padding:80px 20px;background:linear-gradient(135deg,${colors.accent}11,${colors.accent}05)}
.hero h1{font-size:2rem;margin-bottom:16px}
.hero p{font-size:1.1rem;opacity:0.8;max-width:600px;margin:0 auto}
.section{padding:60px 20px;max-width:800px;margin:0 auto}
.section h2{font-size:1.5rem;margin-bottom:20px;color:${colors.accent};border-bottom:2px solid ${colors.accent};padding-bottom:8px}
.section p{line-height:1.8;white-space:pre-line}
.contact{background:${colors.accent}08;padding:60px 20px;text-align:center}
.contact h2{font-size:1.5rem;margin-bottom:20px;color:${colors.accent}}
.contact p{line-height:1.8;white-space:pre-line}
footer{text-align:center;padding:30px 20px;font-size:0.85rem;opacity:0.6}
</style>
</head>
<body>
<div class="hero">
<h1>${esc(formData.siteName)}</h1>
<p>${esc(formData.catchphrase)}</p>
</div>
<div class="section">
<h2>${esc(formData.siteName)}について</h2>
<p>${esc(formData.description)}</p>
</div>
<div class="contact">
<h2>お問い合わせ</h2>
<p>${esc(formData.contactInfo)}</p>
</div>
<footer>&copy; ${new Date().getFullYear()} ${esc(formData.siteName)}</footer>
</body>
</html>`;
}
