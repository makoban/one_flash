/**
 * API Route: POST /api/screenshot
 *
 * Puppeteer を使用して HTML 文字列を PC・スマホ両サイズでレンダリングし、
 * base64 エンコードした PNG スクリーンショットを返す。
 *
 * 本番環境(Linux): @sparticuz/chromium のバンドル Chromium を使用。
 * ローカル開発: システムの Chrome を自動検出。
 *
 * Request:
 *   { html: string }
 *
 * Response:
 *   { pcImage: string, mobileImage: string }  // "data:image/png;base64,..." 形式
 */

import { NextRequest, NextResponse } from "next/server";
import puppeteerCore, { Browser } from "puppeteer-core";

export const runtime = "nodejs";
export const maxDuration = 60;

// ---------------------------------------------------------------------------
// 定数
// ---------------------------------------------------------------------------

const PC_VIEWPORT = { width: 1280, height: 800 } as const;
const MOBILE_VIEWPORT = { width: 390, height: 844, isMobile: true } as const;
const NARROW_MOBILE_WIDTH = 320;
const NETWORK_IDLE_TIMEOUT_MS = 30_000;
const MAX_PAGE_HEIGHT_PC = 5_000;
const MAX_PAGE_HEIGHT_MOBILE = 10_000;

// ---------------------------------------------------------------------------
// Chromium バイナリ取得
// ---------------------------------------------------------------------------

/**
 * 実行環境に応じた Chrome/Chromium のパスを返す。
 * Linux（Render 等のサーバー）では @sparticuz/chromium を使用。
 * ローカル開発ではシステムの Chrome を使用。
 */
async function getChromiumConfig(): Promise<{
  executablePath: string;
  args: string[];
  headless: boolean | "shell";
}> {
  // 環境変数で明示指定がある場合はそれを使用
  if (process.env.CHROME_PATH) {
    return {
      executablePath: process.env.CHROME_PATH,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
      ],
      headless: true,
    };
  }

  // Linux (Render) → @sparticuz/chromium を使用
  if (process.platform === "linux") {
    const chromium = (await import("@sparticuz/chromium")).default;
    chromium.setHeadlessMode = true;
    chromium.setGraphicsMode = false;
    return {
      executablePath: await chromium.executablePath(),
      args: chromium.args,
      headless: chromium.headless,
    };
  }

  // macOS
  if (process.platform === "darwin") {
    return {
      executablePath:
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
      headless: true,
    };
  }

  // Windows
  return {
    executablePath:
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
    headless: true,
  };
}

// ---------------------------------------------------------------------------
// ハンドラー
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest): Promise<NextResponse> {
  let browser: Browser | null = null;

  try {
    const body = (await request.json()) as { html?: string };
    const { html } = body;

    if (!html || typeof html !== "string") {
      return NextResponse.json({ error: "html is required" }, { status: 400 });
    }

    console.log("[screenshot] Launching browser...");
    const config = await getChromiumConfig();
    console.log("[screenshot] executablePath:", config.executablePath);

    browser = await puppeteerCore.launch({
      executablePath: config.executablePath,
      headless: config.headless as true,
      args: config.args,
    });

    // --- PC版スクリーンショット ---
    const pc = await captureScreenshot(
      browser,
      html,
      PC_VIEWPORT,
      MAX_PAGE_HEIGHT_PC
    );
    console.log("[screenshot] PC screenshot captured");

    // --- スマホ版スクリーンショット ---
    const mobile = await captureScreenshot(
      browser,
      html,
      MOBILE_VIEWPORT,
      MAX_PAGE_HEIGHT_MOBILE
    );
    console.log("[screenshot] Mobile screenshot captured");

    const layoutWarnings: string[] = [];
    if (pc.layoutIssue) layoutWarnings.push("パソコン表示で文字の折り返しやはみ出しが見つかりました。公開前に表示をご確認ください。");
    if (mobile.layoutIssue) layoutWarnings.push("スマートフォン表示で文字の折り返しやはみ出しが見つかりました。公開前に表示をご確認ください。");
    return NextResponse.json(
      { pcImage: pc.image, mobileImage: mobile.image, layoutWarnings },
      { status: 200 }
    );
  } catch (error: unknown) {
    console.error("[screenshot] Error:", error);
    const message =
      error instanceof Error ? error.message : "Screenshot generation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (browser) {
      await browser.close();
      console.log("[screenshot] Browser closed");
    }
  }
}

// ---------------------------------------------------------------------------
// ヘルパー関数
// ---------------------------------------------------------------------------

type ViewportOptions = typeof PC_VIEWPORT | typeof MOBILE_VIEWPORT;

function hasLayoutIssue(): boolean {
  const documentWidth = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > documentWidth + 1) return true;

  const range = document.createRange();
  for (const part of document.querySelectorAll<HTMLElement>(".phrase")) {
    const rect = part.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const container = part.closest("h1, h2, p, li, .button, .brand")?.getBoundingClientRect();
    const left = Math.max(0, container?.left ?? 0);
    const right = Math.min(documentWidth, container?.right ?? documentWidth);
    if (rect.left < left - 1 || rect.right > right + 1) return true;

    range.selectNodeContents(part);
    const lines = Array.from(range.getClientRects(), (box) => box.width > 0 ? box.top : null)
      .filter((top): top is number => top !== null);
    if (lines.length > 1 && Math.max(...lines) - Math.min(...lines) > rect.height / 3) return true;
  }
  return false;
}

async function captureScreenshot(
  browser: Browser,
  html: string,
  viewport: ViewportOptions,
  maxHeight: number
): Promise<{ image: string; layoutIssue: boolean }> {
  const page = await browser.newPage();

  try {
    await page.setViewport(viewport);

    // networkidle0（接続が完全に0になるまで待機）は Google Fonts / lucide /
    // 外部画像などの CDN が滞留すると成立せず、タイムアウト（navigation timeout）で
    // 全体が失敗する。networkidle2 + タイムアウト時も続行する方式で堅牢化する。
    try {
      await page.setContent(html, {
        waitUntil: "networkidle2",
        timeout: NETWORK_IDLE_TIMEOUT_MS,
      });
    } catch (err) {
      // 外部リソースが滞留してもレンダリング済みの内容でスクショを続行する
      console.warn(
        "[screenshot] setContent timeout, proceeding with current render:",
        err instanceof Error ? err.message : String(err)
      );
    }

    // Google Fonts のレンダリング完了を待つ（ハング防止のため最大2秒でタイムアウト）
    await Promise.race([
      page.evaluate(() => document.fonts.ready).catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 2000)),
    ]);
    // 追加の安全マージン（フォントレンダリングが反映されるまで）
    await new Promise((resolve) => setTimeout(resolve, 500));

    const hasGeneratedLayout = await page.evaluate(() => Boolean(document.getElementById("oneflash-site-layout")));
    let layoutIssue = false;
    if (hasGeneratedLayout) {
      layoutIssue = await page.evaluate(hasLayoutIssue);
      if ("isMobile" in viewport && !layoutIssue) {
        await page.setViewport({ ...viewport, width: NARROW_MOBILE_WIDTH });
        layoutIssue = await page.evaluate(hasLayoutIssue);
        await page.setViewport(viewport);
      }
    }

    const pageHeight = await page.evaluate(
      (mh: number) =>
        Math.min(document.documentElement.scrollHeight, mh),
      maxHeight
    );

    const screenshot = await page.screenshot({
      type: "png",
      clip: {
        x: 0,
        y: 0,
        width: viewport.width,
        height: pageHeight,
      },
    });

    return { image: `data:image/png;base64,${Buffer.from(screenshot).toString("base64")}`, layoutIssue };
  } finally {
    await page.close();
  }
}
