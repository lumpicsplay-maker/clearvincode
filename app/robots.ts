import type { MetadataRoute } from "next";
import { allowIndexing, siteUrl } from "@/lib/config.ts";

export default function robots(): MetadataRoute.Robots {
  if (!allowIndexing()) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/order", "/ro/order"] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
