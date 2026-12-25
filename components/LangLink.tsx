"use client";
import { usePathname } from "next/navigation";
import type { Locale } from "@/lib/i18n.ts";

export function LangLink({ to, label }: { to: Locale; label: string }) {
  const bare = usePathname().replace(/^\/ro(?=\/|$)/, "") || "/";
  // A full page load, because each language has its own document.
  return <a className="lang" hrefLang={to} lang={to} href={to === "ro" ? `/ro${bare === "/" ? "" : bare}` : bare}>{label}</a>;
}
