import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { TrackOnce } from "@/components/Analytics.tsx";
import { Copy, When } from "@/components/bits.tsx";
import { FileField } from "@/components/FileField.tsx";
import { analyticsEnabled } from "@/lib/analytics.ts";
import { euro } from "@/lib/format.ts";
import { currentOrder } from "@/lib/http.ts";
import { href, t, type Locale } from "@/lib/i18n.ts";
import { mailConfigured } from "@/lib/mail.ts";
import { activeInvoice, orderDocs, orderEvents, orderMessages, orderPlatforms, STAGES, type Invoice, type Order } from "@/lib/orders.ts";
import { currency, enabledCurrencies } from "@/lib/payments.ts";
import { platformName } from "@/lib/platforms.ts";

const Act = ({ name, children, id, files }: { name: string; children: React.ReactNode; id?: string; files?: boolean }) => (
  <form className="stack" id={id} action="/api/order/action" method="post" encType={files ? "multipart/form-data" : undefined}>
    <input type="hidden" name="action" value={name} />{children}
  </form>
);

export async function OrderPage({ locale: l, query }: { locale: Locale; query: { e?: string; ok?: string } }) {
  const o = await currentOrder();
  if (!o) redirect(href(l, "/track"));
  const d = t(l), x = d.order, docs = orderDocs(o.id), kinds = new Set(docs.map((k) => k.kind)), platforms = orderPlatforms(o.id);
  const step = STAGES.indexOf(o.status), stage = step >= 0 ? 2 : o.status === "approved" || o.status === "payment_review" ? 1 : 0;
  const inv = activeInvoice(o.id), messages = orderMessages(o.id), reports = docs.filter((k) => k.kind === "report");
  const note = o.status_note && <div className="note"><b>{x.note}</b>{o.status_note}</div>;
  const canUpload = o.status === "review" || o.status === "info_needed";
  // "Correct" times come from the log of confirmed changes; the last one wins after a step back.
  const at = new Map(orderEvents(o.id).filter((e) => e.type.startsWith("status:")).map((e) => [e.type.slice(7), e.created_at]));

  return (
    <div className="page narrow stack">
      {analyticsEnabled() && o.status === "review" && <TrackOnce event="request_submitted" id={o.id} />}
      {analyticsEnabled() && inv?.mode === "live" && inv.status === "review" && <TrackOnce event="payment_submitted" id={inv.id} />}
      <h1>{x.title}</h1>
      <ol className="stages">{x.stages.map((s, i) => <li key={s} className={i < stage ? "done" : i === stage ? "now" : ""} aria-current={i === stage ? "step" : undefined}>{s}</li>)}</ol>
      {query.e && d.errors[query.e] && <p className="flash bad" role="alert">{d.errors[query.e]}</p>}
      {query.ok && d.ok[query.ok] && <p className="flash" role="status">{d.ok[query.ok]}</p>}

      {o.status === "review" && (
        <section className="panel lead">
          <h2>{x.reviewTitle}</h2><p>{x.reviewText}</p>
          <p>{mailConfigured() && x.link} {x.save} <span className="mono">{o.ref}</span></p>
        </section>
      )}
      {o.status === "info_needed" && <section className="panel lead"><h2>{x.infoTitle}</h2>{note}<p>{x.infoText}</p></section>}
      {canUpload && (
        <section className="panel">
          {kinds.has("evidence") && kinds.has("ownership") ? <p><b>{x.docsOk}</b></p> : (
            <div><b>{x.missing}</b><ul className="bul">
              {!kinds.has("evidence") && <li>{d.form.evidence}</li>}{!kinds.has("ownership") && <li>{d.form.ownership}</li>}
            </ul></div>
          )}
          <Act name="documents" files>
            <FileField name="evidence" label={d.form.evidence} help={d.form.evidenceHelp} d={d.form} />
            <FileField name="ownership" label={d.form.ownership} help={d.form.ownershipHelp} d={d.form} />
            <p className="hint">{d.form.fileRule}</p>
            <button className="btn">{x.addDocs}</button>
          </Act>
        </section>
      )}
      {o.status === "declined" && <section className="panel"><h2>{x.declinedTitle}</h2>{note}<p>{x.declinedText}</p></section>}
      {o.status === "approved" && <Pay o={o} inv={inv} l={l} note={o.status_note} />}
      {o.status === "payment_review" && inv && (
        <section className="panel lead">
          <h2>{x.verifyTitle}</h2><p>{x.verifyText}</p>
          <dl className="sum">
            <div><dt>{x.status}</dt><dd>{x.verifying}</dd></div>
            <div><dt>{x.method}</dt><dd>{inv.amount} {inv.currency}, {currency(inv.currency)?.network}</dd></div>
            <div><dt>{x.txid}</dt><dd className="mono small-text">{inv.txid}</dd></div>
          </dl>
        </section>
      )}
      {step >= 0 && (
        <section className="panel lead">
          <h2>{x.trackTitle}</h2>
          <ol className="timeline">
            {x.track.map((s, i) => {
              const done = i < step || o.status === "completed", now = i === step && !done;
              return <li key={s} className={done ? "done" : now ? "now" : ""} aria-current={i === step ? "step" : undefined}>{s}{i <= step && at.has(STAGES[i]) && <When at={at.get(STAGES[i])!} locale={l} />}</li>;
            })}
          </ol>
          {note}
          {o.status === "completed" && reports.map((r) => <a key={r.id} className="btn" href={`/api/order/report?id=${r.id}`}>{x.report}{reports.length > 1 ? `: ${r.name}` : ""}</a>)}
          <p className="hint">{x.trackNote}</p>
        </section>
      )}

      <section className="panel">
        <dl className="sum">
          {o.price_cents !== null && o.status !== "approved" && <div><dt>{x.price}</dt><dd className="total">{euro(o.price_cents, l)}</dd></div>}
          <div><dt>{x.number}</dt><dd className="mono">{o.ref}</dd></div>
          <div><dt>{x.vin}</dt><dd className="mono">{o.vin}</dd></div>
          <div><dt>{x.platforms}</dt><dd>{platforms.filter((p) => p.included).map((p) => platformName(p.platform_id)).join(", ")}</dd></div>
          {platforms.some((p) => !p.included) && <div><dt>{x.notIncluded}</dt><dd>{platforms.filter((p) => !p.included).map((p) => platformName(p.platform_id)).join(", ")}</dd></div>}
          <div><dt>{x.issue}</dt><dd style={{ whiteSpace: "pre-wrap", fontWeight: 400 }}>{o.description}</dd></div>
        </dl>
      </section>

      <section className="panel" id="messages">
        <h2>{x.messages}</h2>
        {messages.length > 0 && <div className="msgs">{messages.map((m) => (
          <div key={m.id} className={`msg${m.author === "customer" ? " mine" : ""}`}><small>{m.author === "customer" ? x.you : x.team} <When at={m.created_at} locale={l} /></small>{m.body}</div>
        ))}</div>}
        <Act name="message">
          <div className="field"><label htmlFor="body">{x.write}</label><textarea className="input" id="body" name="body" required maxLength={3000} rows={3} /></div>
          <button className="btn ghost">{x.send}</button>
        </Act>
      </section>
      <form action="/api/order/action" method="post"><input type="hidden" name="action" value="leave" /><button className="link">{x.leave}</button></form>
    </div>
  );
}

async function Pay({ o, inv, l, note }: { o: Order; inv?: Invoice; l: Locale; note: string }) {
  const d = t(l), x = d.order, coins = enabledCurrencies();
  const expired = inv ? inv.expires_at < Date.now() : false, test = inv?.mode === "test";
  const picker = (
    <Act name="invoice">
      <fieldset className="field"><legend style={{ marginBottom: 8 }}>{x.method}</legend>
        <div className="coins">{coins.map((c, i) => (
          <label className="coin" key={c.id}><input type="radio" name="currency" value={c.id} defaultChecked={inv ? inv.currency === c.id : i === 0} /><span>{c.label}<small>{c.network}</small></span></label>
        ))}</div>
      </fieldset>
      <button className="btn">{expired ? x.refresh : x.get}</button>
    </Act>
  );
  return (
    <section className="panel lead" id="pay">
      <h2>{x.payTitle}</h2>
      {note ? <div className="flash bad">{x.rejectedTitle}<div style={{ fontWeight: 400 }}>{note}</div></div> : <p>{x.payText}</p>}
      {o.price_cents !== null && <dl className="sum"><div><dt>{x.price}</dt><dd className="total">{euro(o.price_cents, l)}</dd></div></dl>}
      {!inv && picker}
      {inv && (
        <>
          <dl className="sum"><div><dt>{x.status}</dt><dd>{x.waiting}</dd></div><div><dt>{x.network}</dt><dd>{inv.currency}, {currency(inv.currency)?.network}</dd></div></dl>
          {expired ? <p className="flash bad">{x.expired}</p> : (
            <>
              <div className="field"><span className="lab">{x.amount}</span><Copy text={inv.amount} show={`${inv.amount} ${inv.currency}`} label={x.amount} copy={x.copy} copied={x.copied} /></div>
              <div className="field"><span className="lab">{x.address}</span><Copy text={inv.address} label={x.address} copy={x.copy} copied={x.copied} /></div>
              {!test && <div className="qr" aria-hidden="true" dangerouslySetInnerHTML={{ __html: await QRCode.toString(inv.address, { type: "svg", margin: 1 }) }} />}
              <p className="hint">{x.valid} <When at={inv.expires_at} locale={l} />. {x.warn}</p>
            </>
          )}
          {test ? (
            <div className="test"><div><b>{x.testTitle}</b><p>{x.testText}</p></div>
              <Act name="txid"><input type="hidden" name="invoice" value={inv.id} /><input type="hidden" name="txid" value={`TEST-${inv.id.slice(0, 13)}`} /><button className="btn">{x.testButton}</button></Act>
            </div>
          ) : (
            <Act name="txid">
              <input type="hidden" name="invoice" value={inv.id} />
              <div className="field"><label htmlFor="txid">{x.txid}</label><input className="input" id="txid" name="txid" required autoComplete="off" autoCapitalize="none" spellCheck={false} /><p className="hint">{x.txidHelp}</p></div>
              <button className="btn">{x.txidSubmit}</button>
            </Act>
          )}
          {expired ? picker : <details><summary className="link">{x.change}</summary><div style={{ paddingTop: 12 }}>{picker}</div></details>}
        </>
      )}
    </section>
  );
}
