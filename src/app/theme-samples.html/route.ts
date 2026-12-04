import { phraseHtml } from "@/lib/site-content";
import { SITE_THEMES } from "@/lib/site-themes";

const layoutLabels = { split: "文章と写真の左右配置", poster: "写真を大きく配置", offset: "写真を左に配置" };

export function GET() {
  const themes = Object.values(SITE_THEMES).map((theme) => `<li style="--paper:${theme.surface};--ink:${theme.ink};--accent:${theme.accent};--shade:${theme.wash};--on-accent:${theme.onAccent};--type:${theme.serif ? "serif" : "sans-serif"}">
    <div class="theme-preview"><strong>お店のホームページ</strong><p>サービス・料金のご案内</p><span class="swatch-label">お問い合わせ</span></div>
    <h2>${phraseHtml(theme.name, 13)}</h2><p>${phraseHtml(layoutLabels[theme.layout])}</p>
  </li>`).join("\n");
  return new Response(`<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>デザインの雰囲気 | OnePage-Flash</title>
<style>
*{box-sizing:border-box}html{line-break:strict}body{margin:0;background:#f6f3e8;color:#14352b;font:16px/1.7 "Hiragino Sans","Yu Gothic",sans-serif}
main{width:min(92%,1060px);margin:auto;padding:32px 0 60px}h1{font-size:32px;line-height:1.3;margin:0 0 12px}h2,p{margin:0}h1,h2{text-wrap:balance}p{text-wrap:pretty}
.phrase{display:inline-block;white-space:nowrap}ul{list-style:none;margin:24px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:24px}
li{min-width:0}li h2{font-size:19px;margin:7px 0 2px}.theme-preview{background:var(--paper);color:var(--ink);border:1px solid #b8c0b3;border-bottom:7px solid var(--shade);padding:20px}
.theme-preview strong{font:700 24px/1.4 var(--type);white-space:nowrap}.theme-preview p{font-size:14px;margin:4px 0 18px}.swatch-label{display:inline-block;padding:6px 13px;background:var(--accent);color:var(--on-accent);font-size:13px;font-weight:700;white-space:nowrap}
@media(max-width:390px){h1{font-size:27px}}
</style></head><body><main><h1>${phraseHtml("デザインの雰囲気を比べる", 8)}</h1><p>${phraseHtml("配色と文字の見本です。ホームページの配置は、入力内容に合わせて調整されます。")}</p><ul>${themes}</ul></main></body></html>`, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
