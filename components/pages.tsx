import type { Metadata } from "next";
import Link from "next/link";
import { ConsentReset } from "@/components/Analytics.tsx";
import { analyticsEnabled } from "@/lib/analytics.ts";
import { allowIndexing, siteUrl } from "@/lib/config.ts";
import { currentOrder } from "@/lib/http.ts";
import { href, t, type Locale } from "@/lib/i18n.ts";

type PageKey = "home" | "track" | "order" | "terms" | "privacy";
const PATH: Record<PageKey, string> = { home: "/", track: "/track", order: "/order", terms: "/terms", privacy: "/privacy-policy" };

export function meta(l: Locale, page: PageKey): Metadata {
  const m = t(l).meta, path = PATH[page], home = page === "home", index = allowIndexing() && page !== "order";
  const title = home ? m.title : `${m[page]} | ClearVINCode`;
  return {
    metadataBase: new URL(siteUrl()), title, description: home ? m.description : undefined,
    robots: { index, follow: index },
    alternates: page === "order" ? undefined : { canonical: href(l, path), languages: { en: href("en", path), ro: href("ro", path), "x-default": href("en", path) } },
    openGraph: { type: "website", siteName: "ClearVINCode", title, description: m.description, url: href(l, path), locale: l === "ro" ? "ro_RO" : "en_GB", images: [{ url: `/og-${l}.png`, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image" },
  };
}

export async function TrackPage({ locale: l, query }: { locale: Locale; query: { e?: string; ok?: string } }) {
  const d = t(l), o = await currentOrder();
  return (
    <div className="page narrow stack">
      <h1>{d.track.title}</h1>
      {o && <Link className="btn" href={href(l, "/order")}>{d.track.open} ({o.ref})</Link>}
      <p>{d.track.text}</p>
      {query.e && d.errors[query.e] && <p className="flash bad" role="alert">{d.errors[query.e]}</p>}
      {query.ok && d.ok[query.ok] && <p className="flash" role="status">{d.ok[query.ok]}</p>}
      <form className="panel" action="/api/track" method="post">
        <input type="hidden" name="locale" value={l} />
        <div className="field"><label htmlFor="ref">{d.track.ref}</label><input className="input mono" id="ref" name="ref" required placeholder="CV-" autoComplete="off" autoCapitalize="characters" /></div>
        <div className="field"><label htmlFor="em">{d.track.email}</label><input className="input" id="em" name="email" type="email" required autoComplete="email" /></div>
        <button className="btn">{d.track.submit}</button>
      </form>
    </div>
  );
}

export function LegalPage({ locale: l, page }: { locale: Locale; page: "terms" | "privacy" }) {
  const d = t(l);
  return (
    <div className="page narrow legal">
      <h1>{d.meta[page]}</h1>
      <p className="muted" style={{ marginTop: 8 }}>{d.updated}</p>
      {d[page].map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}
      {page === "privacy" && analyticsEnabled() && <p style={{ marginTop: 24 }}><ConsentReset label={d.changeConsent} /></p>}
    </div>
  );
}

export function NotFoundPage({ locale: l }: { locale: Locale }) {
  const d = t(l).notFound;
  return <div className="page narrow stack" style={{ alignContent: "start" }}><h1>{d.title}</h1><p>{d.text}</p><p><Link className="btn" href={href(l)}>{d.back}</Link></p></div>;
}
