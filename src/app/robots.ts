/**
 * robots.txt. Points crawlers at the sitemap and keeps them out of the review
 * queue, the proposal API and the test harness, none of which has anything to
 * index. `/e2e` is a 404 unless `E2E_FIXTURES=1`, so this is belt and braces.
 */
import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/e2e"] }],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
