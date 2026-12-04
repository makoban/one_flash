import type { MetadataRoute } from "next";
import { industrySlugs } from "@/lib/industry-guides";
import { ORIGIN } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "/",
    ...industrySlugs.map((slug) => `/examples/${slug}`),
    "/legal/terms",
    "/legal/privacy",
    "/legal/tokushoho",
  ].map((path) => ({ url: `${ORIGIN}${path}` }));
}
