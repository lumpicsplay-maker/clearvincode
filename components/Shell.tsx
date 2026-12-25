import Link from "next/link";
import { Analytics } from "@/components/Analytics.tsx";
import { LangLink } from "@/components/LangLink.tsx";
import { analyticsEnabled } from "@/lib/analytics.ts";
import { href, t, type Locale } from "@/lib/i18n.ts";
import "@/app/globals.css";

export function Logo() {
  return <span className="logo">Clear<b>VIN</b>Code</span>;
}
export function Shell({ locale: l, children }: { locale: Locale; children: React.ReactNode }) {
  const d = t(l), home = href(l);
  return (
    <html lang={l}>
      <head><link rel="preload" href="/fonts/archivo.woff2" as="font" type="font/woff2" crossOrigin="anonymous" /></head>
      <body>
        <a className="skip" href="#main">{d.nav.skip}</a>
        <header className="top">
          <div className="wrap">
            <Link href={home} aria-label={d.nav.home} style={{ color: "inherit", textDecoration: "none" }}><Logo /></Link>
            <nav>
              <Link href={href(l, "/track")}>{d.nav.track}</Link>
              <LangLink to={l === "en" ? "ro" : "en"} label={d.nav.other} />
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <footer className="bot">
          <div className="wrap">
            <nav>
              <a href={`${home}#how`}>{d.nav.how}</a><a href={`${home}#pricing`}>{d.nav.pricing}</a><a href={`${home}#faq`}>{d.nav.faq}</a><a href={`${home}#contact`}>{d.nav.contact}</a>
              <Link href={href(l, "/terms")}>{d.nav.terms}</Link><Link href={href(l, "/privacy-policy")}>{d.nav.privacy}</Link>
            </nav>
            <p>{d.footer}</p>
          </div>
        </footer>
        {analyticsEnabled() && <Analytics d={d.consent} />}
      </body>
    </html>
  );
}
