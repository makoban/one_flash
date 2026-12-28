/** 作例ページ（/refresh/*.html）だけに付ける案内。お客さまの公開ページも作る renderSite には入れない */
const STYLE = `<style>
html{scroll-padding-bottom:72px}
.opf-sample-bar{position:sticky;bottom:0;z-index:1;padding-bottom:env(safe-area-inset-bottom);background:#14352b;color:#fff;line-height:1.4}
.opf-sample-bar div.shell{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-block:8px}
.opf-sample-bar a{display:inline-flex;align-items:center;min-height:44px;white-space:nowrap}
.opf-sample-bar a:focus-visible{outline-color:#fff;outline-offset:2px}
/* 帯の上に重ねて出す。ページの高さが変わると、押している途中のリンクがずれる */
.opf-sample-bar [role=status]{position:absolute;inset:auto 0 calc(100% - 1px);background:inherit}
.opf-sample-note{padding-block:10px 3px;font-size:13px;line-height:1.6}
.opf-sample-note span{display:inline-block}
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

/** 作例の予約先・電話番号・メールは架空なので、押しても移動させず、その場で説明する */
const EXPLAIN_CONTACT = `<script>
(function(){
  var note=document.querySelector(".opf-sample-note");
  document.addEventListener("pointerdown",function(){note.hidden=true});
  document.addEventListener("click",function(event){
    if(!event.target.closest('main a:not([href^="#"])'))return;
    event.preventDefault();
    note.hidden=false;
  });
})();
</script>`;

export function addPreviewBar(html: string, slug: string): string {
  const bar = `<aside class="opf-sample-bar" aria-label="OnePage-Flashのご案内">
<div role="status"><p class="shell opf-sample-note" hidden><span>作例の連絡先は架空です。</span><span>実際のページでは、</span><span>入力した予約先や</span><span>電話番号に</span><span>つながります。</span></p></div>
<div class="shell">
<a class="opf-sample-guide" href="/examples/${slug}"><b>OnePage-Flash</b><span>この作例の作り方</span></a>
<a class="opf-sample-cta" href="/create">無料でプレビューを作る<span aria-hidden="true">↗</span></a>
</div></aside>
${TRACK_CLICK}
${EXPLAIN_CONTACT}
`;
  return html.replace("</head>", () => `${STYLE}</head>`).replace("</body>", () => `${bar}</body>`);
}
