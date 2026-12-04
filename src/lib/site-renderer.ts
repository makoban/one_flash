import { attachGeneratedImage, HERO_SLOT } from "./generated-site-image";
import { contactLinks, escapeHtml, linkedPhraseHtml, organizeSiteContent, phraseHtml, SECTION_TITLES } from "./site-content";
import { SITE_THEMES } from "./site-themes";
import type { SitePlan } from "./site-content";
import type { SiteFormData } from "./site-form";

interface SamplePicture {
  src: string;
  mobileSrc: string;
  alt: string;
}

const TYPE_AND_LAYOUT = `
*{box-sizing:border-box}
html{line-break:strict;word-break:normal;scroll-behavior:smooth}
body{margin:0;color:var(--ink);background:var(--surface);font:16px/1.9 "Hiragino Sans","Noto Sans JP","Yu Gothic",Meiryo,sans-serif}
main,section,div,article,header,footer{min-width:0}
a{color:inherit;text-underline-offset:.2em}
a:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
img{display:block;max-width:100%;height:auto}
h1,h2,p,figure{margin:0}
h1,h2{font-family:var(--heading);line-height:1.27;text-wrap:balance}
p,li{text-wrap:pretty}
.phrase{display:inline-block;white-space:nowrap}
.long-phrase{word-break:normal}
.technical{overflow-wrap:anywhere}
.shell{width:min(calc(100% - clamp(32px,8vw,112px)),1200px);margin-inline:auto}
.masthead{border-bottom:1px solid color-mix(in srgb,var(--ink) 20%,transparent)}
.masthead .shell,.site-footer .shell{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding-block:18px}
.brand{font-family:var(--heading);font-weight:700;font-size:clamp(16px,2vw,22px);text-decoration:none}
.nav-jump{font-size:14px;font-weight:700;white-space:nowrap}
.hero{display:grid;align-items:center;gap:clamp(24px,6vw,88px);padding-block:clamp(34px,7vw,108px);grid-template-columns:minmax(0,1fr)}
.hero-copy{padding-block:8px;min-width:0}
.hero h1{font-size:clamp(31px,5.5vw,75px);letter-spacing:-.045em}
.hero h1.long-title{font-size:clamp(23px,4.2vw,51px)}
.hero-intro{margin-top:clamp(16px,3vw,30px);max-width:42em;font-size:clamp(15px,2vw,18px)}
.button{display:inline-flex;align-items:center;justify-content:center;gap:.6rem;max-width:100%;min-height:48px;padding:.7em 1.22em;border-radius:2px;background:var(--accent);color:var(--on-accent);font-weight:700;text-decoration:none;line-height:1.4}
.hero .button{margin-top:clamp(18px,3vw,32px)}
.hero-media{min-width:0}
.hero-media img{width:100%;object-fit:cover;aspect-ratio:4/3;max-height:min(68vh,660px)}
.hero-media [data-oneflash-cover] img{height:auto!important;aspect-ratio:4/3!important;border-radius:0!important}
.hero-media .image-credit{margin-top:6px;font-size:12px;color:var(--ink);opacity:.8}
.hero-media picture{display:block}
.copy-section{padding-block:clamp(26px,5vw,66px);border-top:1px solid color-mix(in srgb,var(--ink) 25%,transparent)}
.copy-section h2,.contact h2{font-size:clamp(22px,3.5vw,38px);letter-spacing:-.03em}
.copy-section h2{margin-bottom:18px}
.entries{list-style:none;margin:0;padding:0;min-width:0}
.entries li{padding:11px 0;border-bottom:1px solid color-mix(in srgb,var(--ink) 17%,transparent);max-width:100%}
.entries li:first-child{padding-top:0}
.entries li:last-child{border-bottom:0}
.entries strong{font-weight:750;color:var(--accent)}
.service-entry strong{display:block;font-family:var(--heading);font-size:clamp(18px,2vw,23px);line-height:1.4;margin-bottom:6px}
.service-entry p{font-size:15px}
#services .entries li{padding-block:14px}
#services .entries li:first-child{padding-top:0}
.contact{margin-top:clamp(28px,5vw,64px);background:var(--wash)}
.contact .shell{padding-block:clamp(32px,6vw,84px)}
.contact h2{margin-bottom:20px}
.contact .button{margin-bottom:20px}
.contact .entries{max-width:48em}
.site-footer .shell{font-size:13px}
.sample-notice{margin-left:auto;font-size:12px}
@media(min-width:750px){
  .hero.split.has-image{grid-template-columns:minmax(0,1fr) minmax(0,1.06fr)}
  .hero.offset.has-image{grid-template-columns:minmax(0,1.19fr) minmax(0,1fr)}
  .hero.offset.has-image .hero-copy{grid-column:2;grid-row:1}
  .hero.offset.has-image .hero-media{grid-column:1;grid-row:1}
  .hero.poster{gap:28px;padding-block:clamp(44px,7vw,92px)}
  .hero.poster .hero-copy{max-width:840px}
  .hero.poster .hero-media img{aspect-ratio:2.2!important}
  .copy-section{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1.85fr);gap:32px}
  #services:has(.service-entry){display:block}
  #services:has(.service-entry) h2{margin-bottom:24px}
  #services:has(.service-entry) .entries{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:24px}
  #services:has(.service-entry) .entries li{border:0;border-top:2px solid var(--accent);padding-block:16px}
  .copy-section h2{margin:0}
}
@media(max-width:749px){
  .hero-media img,.hero-media [data-oneflash-cover] img{aspect-ratio:1.2!important}
}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

export function renderSite(
  input: SiteFormData,
  { plan, cover, example }: { plan?: SitePlan; cover?: string; example?: SamplePicture } = {},
): string {
  const theme = Object.hasOwn(SITE_THEMES, input.colorTheme) ? SITE_THEMES[input.colorTheme] : SITE_THEMES["modern-minimal"];
  const headings = theme.serif ? '"Hiragino Mincho ProN","Noto Serif JP","Yu Mincho",serif' : '"Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';
  const cssVariables = `:root{--surface:${theme.surface};--ink:${theme.ink};--accent:${theme.accent};--wash:${theme.wash};--on-accent:${theme.onAccent};--heading:${headings}}`;
  const brand = input.siteName.trim();
  const headline = input.catchphrase.trim().replace(/\s*\n\s*/g, " ");
  const { introduction, sections } = organizeSiteContent(input, plan);
  const contactLines = input.contactInfo.split(/\r\n?|\n/).map((line) => line.trim()).filter(Boolean);
  const linksByLine = contactLines.map((line) => contactLinks(line));
  const links = linksByLine.flat();
  const mainLink = links.find(({ label }) => label === "予約する" || label === "相談する") ??
    links.find(({ href }) => /^tel:|^mailto:/i.test(href)) ?? links[0];
  const action = (href: string, label: string) => `<a class="button" href="${escapeHtml(href)}"><span class="phrase">${escapeHtml(label)}</span><span aria-hidden="true">↗</span></a>`;
  const examplePicture = example ? `<picture><source media="(max-width:749px)" srcset="${escapeHtml(example.mobileSrc)}"><img src="${escapeHtml(example.src)}" width="1200" height="800" fetchpriority="high" decoding="async" alt="${escapeHtml(example.alt)}"></picture>` : "";
  const heroMedia = cover ? `${HERO_SLOT}<p class="image-credit">画像はイメージです</p>` : examplePicture;
  const entryItem = (text: string, service: boolean) => {
    const label = /^([^：｜]{2,20})[：｜]/u.exec(text);
    if (!label) return `<li>${linkedPhraseHtml(text, contactLinks(text), brand)}</li>`;
    const detail = text.slice(label[0].length);
    const content = linkedPhraseHtml(detail, contactLinks(detail), brand);
    if (service) return `<li class="service-entry"><strong>${phraseHtml(label[1], 12, brand)}</strong><p>${content}</p></li>`;
    return `<li><strong>${phraseHtml(label[0], 14, brand)}</strong>${content}</li>`;
  };
  const pageDescription = introduction ?? input.description.trim().slice(0, 110);

  const html = `<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(brand)}</title><meta name="description" content="${escapeHtml(pageDescription)}">
${example ? '<meta name="robots" content="noindex">' : ""}
<style id="oneflash-site-layout">${cssVariables}${TYPE_AND_LAYOUT}</style></head>
<body>
<header class="masthead" id="top"><div class="shell"><a class="brand" href="#top">${phraseHtml(brand, 12, brand)}</a><a class="nav-jump" href="#contact">お問い合わせ</a></div></header>
<main>
  <section class="hero shell ${plan?.layout ?? theme.layout}${heroMedia ? " has-image" : ""}" aria-labelledby="headline">
    <div class="hero-copy">
      <h1 id="headline"${headline.length > 37 ? ' class="long-title"' : ""}>${phraseHtml(headline, 7.7, brand)}</h1>
      ${introduction ? `<p class="hero-intro">${linkedPhraseHtml(introduction, contactLinks(introduction), brand)}</p>` : ""}
      ${mainLink ? action(mainLink.href, mainLink.label) : action("#contact", "お問い合わせへ")}
    </div>
    ${heroMedia ? `<div class="hero-media">${heroMedia}</div>` : ""}
  </section>
  <div class="shell">
  ${sections.map(([kind, entries]) => `<section class="copy-section" id="${kind}" aria-labelledby="title-${kind}"><h2 id="title-${kind}">${phraseHtml(SECTION_TITLES[kind], 11)}</h2><ul class="entries">${entries.map((text) => entryItem(text, kind === "services")).join("")}</ul></section>`).join("\n  ")}
  </div>
  <section class="contact" id="contact" aria-labelledby="contact-title"><div class="shell"><h2 id="contact-title">お問い合わせ</h2>
    ${mainLink ? action(mainLink.href, mainLink.label) : ""}
    <ul class="entries">${contactLines.map((line, index) => `<li>${linkedPhraseHtml(line, linksByLine[index], brand)}</li>`).join("")}</ul>
  </div></section>
</main>
<footer class="site-footer"><div class="shell"><span>${phraseHtml(brand, 16, brand)}</span>${example ? '<span class="sample-notice">架空の事業を使った制作例です</span>' : ""}</div></footer>
</body></html>`;
  return attachGeneratedImage(html, cover);
}
