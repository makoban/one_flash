export const HERO_SLOT = '<div data-oneflash-hero-slot></div>';

const heroSlotPattern = /<div\s+data-oneflash-hero-slot(?:\s*=\s*["']["'])?\s*>\s*<\/div>/gi;
const heroFramePattern = /<figure\s+data-oneflash-cover[^>]*>[\s\S]*?<\/figure>/i;
const heroSrcPattern = /\bsrc=["']data:image\/webp;base64,([A-Za-z0-9+/]+={0,2})["']/i;

export function separateGeneratedImage(html: string): { html: string; image?: string } {
  const frame = html.match(heroFramePattern)?.[0];
  if (!frame) return { html };
  const image = frame.match(heroSrcPattern)?.[1];
  return { html: html.replace(frame, HERO_SLOT), image };
}

export function attachGeneratedImage(html: string, image?: string): string {
  if (!image) return html.replace(heroSlotPattern, "");
  const frame = `<figure data-oneflash-cover style="margin:0;min-width:0">
  <img src="data:image/webp;base64,${image}" width="1536" height="1024" alt="" decoding="async" style="display:block;width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;border-radius:12px">
</figure>`;
  let replaced = false;
  const result = html.replace(heroSlotPattern, () => {
    if (replaced) return "";
    replaced = true;
    return frame;
  });
  if (replaced) return result;
  return result.replace(/<\/h1>/i, (headingEnd) => headingEnd + frame);
}
