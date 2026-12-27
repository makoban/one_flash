import { addPreviewBar } from "@/lib/sample-page";
import { SITE_EXAMPLES } from "@/lib/site-examples";
import { renderSite } from "@/lib/site-renderer";

export async function GET(_request: Request, { params }: { params: Promise<{ sample: string }> }) {
  const { sample } = await params;
  const slug = sample.replace(/\.html$/, "");
  if (!sample.endsWith(".html") || !Object.hasOwn(SITE_EXAMPLES, slug)) {
    return new Response(null, { status: 404 });
  }
  const { input, plan, photoAlt } = SITE_EXAMPLES[slug];
  const html = renderSite(input, {
    plan,
    example: {
      src: `/refresh/${slug}-studio-1200.webp`,
      mobileSrc: `/refresh/${slug}-studio-480.webp`,
      alt: photoAlt,
    },
  });
  return new Response(addPreviewBar(html, slug), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
