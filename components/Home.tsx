import Link from "next/link";
import { RequestForm } from "@/components/RequestForm.tsx";
import { contact, siteUrl } from "@/lib/config.ts";
import { href, t, type Locale } from "@/lib/i18n.ts";

export function Home({ locale: l }: { locale: Locale }) {
  const d = t(l), c = contact(), url = siteUrl() + href(l);
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${siteUrl()}/#org`, name: "ClearVINCode", url: siteUrl(), sameAs: [`https://t.me/${c.telegram}`] },
      { "@type": "Service", name: d.meta.title.split(" | ")[0], description: d.meta.description, provider: { "@id": `${siteUrl()}/#org` }, url, offers: { "@type": "Offer", priceCurrency: "EUR", priceSpecification: { "@type": "PriceSpecification", minPrice: 250, priceCurrency: "EUR" } } },
      { "@type": "FAQPage", inLanguage: l, mainEntity: d.faq.items.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <section className="hero">
        <div className="wrap">
          <div className="hero-copy">
            <h1>{d.hero.title.split(/(?<=\?) /).map((s) => <span key={s}>{s} </span>)}</h1>
            <p>{d.hero.text}</p>
            <ul className="points">{d.hero.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
          <RequestForm locale={l} d={d.form} errors={d.errors} />
        </div>
      </section>
      <section className="sec wrap" id="how">
        <h2>{d.how.title}</h2>
        <ol className="steps">{d.how.steps.map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}</ol>
        <div className="fair"><h3>{d.how.fairTitle}</h3><p>{d.how.fair}</p></div>
      </section>
      <section className="sec wrap" id="pricing">
        <div className="price">
          <div>
            <h2>{d.pricing.title}</h2>
            <p className="num"><small>{d.pricing.from}</small>{l === "ro" ? "250 €" : "€250"}</p>
            <p style={{ marginTop: 14 }}>{d.pricing.per}</p>
          </div>
          <div>
            <p className="txt">{d.pricing.text}</p>
            <ul>{d.pricing.list.map((x) => <li key={x}>{x}</li>)}</ul>
            <a className="btn" href="#request">{d.pricing.cta}</a>
          </div>
        </div>
      </section>
      <section className="sec wrap split" id="faq">
        <h2>{d.faq.title}</h2>
        <div className="faq">{d.faq.items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <section className="sec wrap split contact" id="contact">
        <h2>{d.contact.title}</h2>
        <div>
          <p>{d.contact.text}</p>
          <div className="btns">
            <a className="btn" data-contact href={`https://t.me/${c.telegram}`} rel="noopener">{d.contact.telegram}</a>
            {c.email && <a className="btn ghost" data-contact href={`mailto:${c.email}`}>{d.contact.email}</a>}
          </div>
          <Link href={href(l, "/track")}>{d.contact.tracked}</Link>
        </div>
      </section>
    </>
  );
}
