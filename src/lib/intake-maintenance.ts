import { NextResponse, type NextRequest } from "next/server";

const maintenanceMessage = "ただいまサービス工事中です。新規ホームページの作成受付を一時休止しています。";
const maintenanceHeaders = {
  "Cache-Control": "no-store",
  "Retry-After": "3600",
};

const maintenancePage = `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>サービス工事中 | OnePage-Flash</title>
  <style>
    *{box-sizing:border-box}
    body{margin:0;min-height:100svh;display:grid;place-items:center;background:#f8f6ed;color:#192f29;font-family:"Hiragino Sans","Yu Gothic",Meiryo,sans-serif;padding:clamp(20px,6vw,80px)}
    main{width:min(100%,620px);border-block-start:4px solid #376854;padding-block:28px 48px}
    .brand{font-family:system-ui,sans-serif;font-size:15px;font-weight:720;letter-spacing:.03em;margin:0 0 48px;white-space:nowrap}
    h1{font-size:clamp(30px,6vw,60px);letter-spacing:-.045em;line-height:1.35;margin:0 0 24px;text-wrap:balance}
    p{font-size:clamp(15px,2.5vw,18px);line-height:1.9;margin:0 0 10px;line-break:strict;text-wrap:pretty}
    span{display:inline-block;white-space:nowrap}
  </style>
</head>
<body>
  <main>
    <p class="brand">OnePage-Flash</p>
    <h1><span>ただいま</span><span>サービス工事中です</span></h1>
    <p><span>新規ホームページの</span><span>作成受付を</span><span>一時休止しています。</span></p>
    <p><span>公開済みのホームページは</span><span>引き続きご利用いただけます。</span></p>
  </main>
</body>
</html>`;

export function maintenanceResponse(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: maintenanceMessage }, { status: 503, headers: maintenanceHeaders });
  }

  return new NextResponse(request.method === "HEAD" ? null : maintenancePage, {
    status: 503,
    headers: { ...maintenanceHeaders, "Content-Type": "text/html; charset=utf-8" },
  });
}
