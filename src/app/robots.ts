import type { MetadataRoute } from "next";

import { SITE_URL } from "@/lib/site-meta";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // The apps and share links are behind sign-in or a secret address; keep crawlers out of them and the API.
      disallow: ["/api/", "/share/", "/signal/", "/outlier/", "/workspace/", "/qa/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
