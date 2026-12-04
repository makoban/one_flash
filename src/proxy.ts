/**
 * Next.js Proxy: 新規受付の工事中表示とAPIレート制限
 *
 * in-memory Map ベース（Render 単一インスタンス対応）
 * サーバー再起動でリセットされるが、単一インスタンスなら十分。
 */

import { env } from "node:process";
import { NextRequest, NextResponse } from "next/server";
import { maintenanceResponse } from "./lib/intake-maintenance";

// ---------------------------------------------------------------------------
// レート制限設定
// ---------------------------------------------------------------------------

interface RateLimitConfig {
  windowMs: number;  // ウィンドウ期間（ミリ秒）
  maxRequests: number; // ウィンドウ内の最大リクエスト数
}

const RATE_LIMITS: Record<string, RateLimitConfig> = {
  "/api/generate": { windowMs: 60_000, maxRequests: 5 },
  // ジョブ開始も同期生成と同等に制限（ポーリング用の /api/generate-job-status は制限しない）
  "/api/generate-job": { windowMs: 60_000, maxRequests: 5 },
  "/api/create-checkout-session": { windowMs: 60_000, maxRequests: 3 },
  "/api/billing-portal": { windowMs: 60_000, maxRequests: 5 },
  "/api/revise": { windowMs: 60_000, maxRequests: 5 },
  // パスワード総当たり防止（正規の編集ログイン/再公開は数回で足りる）
  "/api/verify": { windowMs: 60_000, maxRequests: 10 },
  "/api/publish": { windowMs: 60_000, maxRequests: 10 },
};

// ---------------------------------------------------------------------------
// in-memory ストア
// ---------------------------------------------------------------------------

interface RequestRecord {
  count: number;
  resetAt: number;
}

const store = new Map<string, RequestRecord>();

// 5分ごとに古いエントリをクリーンアップ
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of store) {
    if (record.resetAt < now) {
      store.delete(key);
    }
  }
}, 300_000);

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// These endpoints also serve existing customers during the intake pause.
const existingCustomerPaths = new Set(["/api/revise", "/api/verify", "/api/publish", "/api/billing-portal"]);

export function proxy(request: NextRequest): NextResponse | undefined {
  const pathname = request.nextUrl.pathname;
  if (env.ONEFLASH_ACCEPTING_NEW_SITES !== "true" && !existingCustomerPaths.has(pathname)) {
    return maintenanceResponse(request);
  }

  const config = RATE_LIMITS[pathname];

  if (!config) return undefined;

  // クライアントIP取得（Render/Cloudflare 対応）
  const ip =
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    request.headers.get("x-real-ip") ??
    "unknown";

  const key = `${ip}:${pathname}`;
  const now = Date.now();

  let record = store.get(key);

  if (!record || record.resetAt < now) {
    record = { count: 0, resetAt: now + config.windowMs };
    store.set(key, record);
  }

  record.count++;

  if (record.count > config.maxRequests) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    return NextResponse.json(
      { error: `リクエスト回数の上限に達しました。${retryAfter}秒後にお試しください。` },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "X-RateLimit-Limit": String(config.maxRequests),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(record.resetAt),
        },
      }
    );
  }

  return undefined;
}

export const config = {
  matcher: [
    "/",
    "/start/:path*",
    "/create/:path*",
    "/preview/:path*",
    "/refresh/:path*",
    "/api/generate",
    "/api/generate-job",
    "/api/moderate",
    "/api/create-checkout-session",
    "/api/billing-portal",
    "/api/revise",
    "/api/verify",
    "/api/publish",
  ],
};
