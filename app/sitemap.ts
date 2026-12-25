import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config.ts";
import { href, LOCALES } from "@/lib/i18n.ts";

export default function sitemap(): MetadataRoute.Sitemap {
  const abs = (l: "en" | "ro", p: string) => siteUrl() + href(l, p);
  return ["/", "/track", "/terms", "/privacy-policy"].flatMap((p) => LOCALES.map((l) => ({ url: abs(l, p), alternates: { languages: { en: abs("en", p), ro: abs("ro", p) } } })));
}
