import type { MetadataRoute } from "next";
import { ORIGIN } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: ["*", "OAI-SearchBot"].map((userAgent) => ({
      userAgent,
      allow: "/",
      disallow: ["/admin", "/api/"],
    })),
    sitemap: `${ORIGIN}/sitemap.xml`,
  };
}
