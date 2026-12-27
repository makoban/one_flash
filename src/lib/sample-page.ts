/** 作例ページ（/refresh/*.html）だけに付ける案内。お客さまの公開ページも作る renderSite には入れない */
const STYLE = `<style>
html{scroll-padding-bottom:72px}
.opf-sample-bar{position:sticky;bottom:0;z-index:1;padding-bottom:env(safe-area-inset-bottom);background:#14352b;color:#fff;line-height:1.4}
.opf-sample-bar .shell{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-block:8px}
.opf-sample-bar a{display:inline-flex;align-items:center;min-height:44px;white-space:nowrap}
.opf-sample-bar a:focus-visible{outline-color:#fff;outline-offset:2px}
.opf-sample-guide{flex-wrap:wrap;column-gap:1em;align-content:center;font-size:12px;text-decoration:none}
.opf-sample-guide span{text-decoration:underline;text-underline-offset:.24em}
.opf-sample-cta{flex:none;gap:.5em;padding-inline:12px;background:#e5f2aa;color:#14352b;font-size:13px;font-weight:700;text-decoration:none}
@media(max-width:359px){.opf-sample-cta span{display:none}}
@media(min-width:750px){.opf-sample-guide{font-size:14px}.opf-sample-cta{padding-inline:20px;font-size:15px}}
</style>`;

/** ほかの「無料プレビュー」ボタンと同じ cta_click を、同じセッションで記録する */
const TRACK_CLICK = `<script>
document.querySelector(".opf-sample-cta").addEventListener("click",function(){
  try{
    var event=JSON.parse(sessionStorage.getItem("opf_utm")||"{}");
    event.eventType="cta_click";
    event.sessionId=sessionStorage.getItem("opf_session_id")||undefined;
    event.pageUrl=location.href;
    event.referrer=document.referrer||undefined;
    navigator.sendBeacon("/api/track",new Blob([JSON.stringify(event)],{type:"application/json"}));
  }catch(e){}
});
</script>`;

export function addPreviewBar(html: string, slug: string): string {
  const bar = `<aside class="opf-sample-bar" aria-label="OnePage-Flashのご案内"><div class="shell">
<a class="opf-sample-guide" href="/examples/${slug}"><b>OnePage-Flash</b><span>この作例の作り方</span></a>
<a class="opf-sample-cta" href="/create">無料でプレビューを作る<span aria-hidden="true">↗</span></a>
</div></aside>
${TRACK_CLICK}
`;
  return html.replace("</head>", () => `${STYLE}</head>`).replace("</body>", () => `${bar}</body>`);
}
