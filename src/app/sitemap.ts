import type { MetadataRoute } from "next";
import { industryGuides, industrySlugs } from "@/lib/industry-guides";
import { ORIGIN } from "@/lib/seo";

/** updated は本文を実際に書き換えた日。再デプロイだけの日には動かさない */
const pages = [
  { path: "/", updated: "2026-12-05" },
  ...industrySlugs.map((slug) => ({ path: `/examples/${slug}`, updated: industryGuides[slug].updated })),
  { path: "/legal/terms", updated: "2026-12-05" },
  { path: "/legal/privacy", updated: "2026-12-05" },
  { path: "/legal/tokushoho", updated: "2026-12-05" },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return pages.map(({ path, updated }) => ({ url: `${ORIGIN}${path}`, lastModified: updated }));
}
