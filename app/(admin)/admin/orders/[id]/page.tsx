import { notFound } from "next/navigation";
import { AdminShell, requireAdmin } from "@/components/AdminShell.tsx";
import { Confirm, When } from "@/components/bits.tsx";
import { ADMIN_ERRORS, STATUS, TEAM_TURN } from "@/lib/admin-labels.ts";
import { all } from "@/lib/db.ts";
import { euro } from "@/lib/format.ts";
import { activeInvoice, getOrder, orderDocs, orderEvents, orderInvoices, orderMessages, orderPlatforms, STAGES } from "@/lib/orders.ts";
import { currency } from "@/lib/payments.ts";
import { platformName } from "@/lib/platforms.ts";

const KIND = { evidence: "Proof of the error", ownership: "Ownership or authorization", report: "Final report" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ e?: string; ok?: string }> }) {
  await requireAdmin();
  const o = getOrder((await params).id), { e, ok } = await searchParams;
  if (!o) notFound();
  const docs = orderDocs(o.id), platforms = orderPlatforms(o.id), inv = activeInvoice(o.id), invoices = orderInvoices(o.id), messages = orderMessages(o.id);
  const emails = all<{ id: number; kind: string; status: string; error: string; created_at: number }>("SELECT * FROM emails WHERE order_id = ? ORDER BY id DESC LIMIT 10", o.id);
  const step = STAGES.indexOf(o.status), next = step >= 0 ? STAGES[step + 1] : undefined, prev = step > 0 ? STAGES[step - 1] : undefined;
  const has = (k: string) => docs.some((d) => d.kind === k), reviewing = o.status === "review" || o.status === "info_needed", ready = has("evidence") && has("ownership");
  const Act = ({ name, children, files }: { name: string; children: React.ReactNode; files?: boolean }) => (
    <form className="stack" action={`/api/admin/orders/${o.id}`} method="post" encType={files ? "multipart/form-data" : undefined}><input type="hidden" name="action" value={name} />{children}</form>
  );
  const Note = ({ id, label, required = true }: { id: string; label: string; required?: boolean }) => (
    <div className="field"><label htmlFor={id}>{label}</label><textarea className="input" id={id} name="note" required={required} minLength={required ? 5 : undefined} maxLength={2000} rows={3} /></div>
  );
  const Tick = ({ name, children }: { name: string; children: React.ReactNode }) => <label className="check"><input type="checkbox" name={name} value="yes" required /><span>{children}</span></label>;

  return (
    <AdminShell>
      <div className="row" style={{ justifyContent: "start", flexWrap: "wrap" }}><h1 className="mono" style={{ letterSpacing: 0 }}>{o.ref}</h1><span className={`st${TEAM_TURN.includes(o.status) ? " act" : ""}`}>{STATUS[o.status]}</span></div>
      {e && <p className="flash bad" role="alert">{ADMIN_ERRORS[e] ?? ADMIN_ERRORS.server}</p>}
      {ok && <p className="flash" role="status">Saved.</p>}
      <div className="cols">
        <div className="stack">
          {reviewing && (
            <section className="panel lead">
              <h2>Verify eligibility</h2>
              {!ready && <p className="flash bad">Missing: {[!has("evidence") && "proof of the error", !has("ownership") && "ownership or authorization"].filter(Boolean).join(" and ")}. Approval is blocked until it is uploaded.</p>}
              <Act name="approve">
                <Tick name="ownership">The customer owns the vehicle or is authorized by its owner.</Tick>
                <Tick name="evidence">The documents show that the reported record is inaccurate, or that its removal is lawful.</Tick>
                <Tick name="lawful">The correction does not hide accurate history relevant to a buyer.</Tick>
                <div className="field"><label htmlFor="basis">Evidence basis (internal)</label><textarea className="input" id="basis" name="basis" required minLength={20} rows={3} aria-describedby="basis-h" /><p className="hint" id="basis-h">Which record is wrong, and which document proves it.</p></div>
                <fieldset className="field"><legend style={{ marginBottom: 8 }}>Accepted platforms</legend><div className="chips">{platforms.map((p) => <label className="chip" key={p.platform_id}><input type="checkbox" name="platforms" value={p.platform_id} defaultChecked /><span>{platformName(p.platform_id)}</span></label>)}</div></fieldset>
                <div className="field"><label htmlFor="price">Confirmed price (EUR)</label><input className="input" id="price" name="price" type="number" min={250} step="0.01" defaultValue={250} required /></div>
                <button className="btn" disabled={!ready} style={ready ? undefined : { cursor: "not-allowed" }}>Approve and request payment</button>
              </Act>
              {o.status === "review" && <details className="or"><summary>Ask for more information</summary><Act name="info"><Note id="n-info" label="What the customer should send" /><button className="btn">Send to customer</button></Act></details>}
              <details className="or"><summary>Decline request</summary><Act name="decline"><Note id="n-decline" label="Reason, shown to the customer" /><Confirm className="btn danger" text="Decline this request? The customer will be told and this cannot be undone.">Decline request</Confirm></Act></details>
            </section>
          )}
          {o.status === "approved" && <section className="panel"><h2>Waiting for payment</h2><p>The customer has been asked to pay {euro(o.price_cents!, "en")}. {inv ? `Payment details shown: ${inv.amount} ${inv.currency}.` : "No payment method chosen yet."}</p></section>}
          {o.status === "payment_review" && inv && (
            <section className="panel lead">
              <h2>Verify payment</h2>
              {inv.mode === "test" && <p className="test"><b>Simulated payment. No funds were sent.</b></p>}
              {inv.late === 1 && <p className="flash bad">Submitted after the rate expired. Check when the transfer was made and its value.</p>}
              <dl className="sum">
                <div><dt>Expected</dt><dd>{inv.amount} {inv.currency} on {currency(inv.currency)?.network} ({euro(inv.eur_cents, "en")})</dd></div>
                <div><dt>To address</dt><dd className="mono small-text">{inv.address}</dd></div>
                <div><dt>Transaction ID</dt><dd className="mono small-text">{inv.mode === "live" ? <a href={currency(inv.currency)!.explorer + inv.txid} target="_blank" rel="noopener noreferrer">{inv.txid}</a> : inv.txid}</dd></div>
              </dl>
              <Act name="confirm_payment"><input type="hidden" name="invoice" value={inv.id} /><Tick name="verified">{inv.mode === "test" ? "I am confirming a simulated test payment." : "I checked the amount, network, receiving address and confirmations on the blockchain."}</Tick><button className="btn">Confirm payment</button></Act>
              <details className="or"><summary>Reject payment</summary><Act name="reject_payment"><input type="hidden" name="invoice" value={inv.id} /><Note id="n-reject" label="Reason, shown to the customer" /><Confirm className="btn danger" text="Reject this payment and ask the customer to pay again?">Reject payment</Confirm></Act></details>
            </section>
          )}
          {step >= 0 && (
            <section className="panel lead">
              <h2>Order progress</h2>
              <ol className="timeline">{STAGES.map((s, i) => <li key={s} className={i < step || o.status === "completed" ? "done" : i === step ? "now" : ""}>{STATUS[s]}</li>)}</ol>
              {next && (
                <Act name="advance"><input type="hidden" name="to" value={next} /><Note id="n-adv" label="Note to the customer (optional)" required={false} />
                  {next === "completed" && !has("report") && <p className="hint">Upload the final report first.</p>}
                  <Confirm className="btn" text={`Set the status to “${STATUS[next]}” and notify the customer?`}>Move to “{STATUS[next]}”</Confirm></Act>
              )}
              {step > 0 && <details className="or"><summary>Upload final report</summary><Act name="report" files><div className="field"><label htmlFor="report">PDF file</label><input className="input" id="report" name="report" type="file" accept="application/pdf" required /><p className="hint">The customer can download it once the service is completed.</p></div><button className="btn">Upload report</button></Act></details>}
              {prev && <details className="or"><summary>Correct a wrong status</summary><Act name="back"><Note id="n-back" label="Reason, shown to the customer" /><button className="btn danger">Move back to “{STATUS[prev]}”</button></Act></details>}
            </section>
          )}
          <section className="panel">
            <h2>Messages</h2>
            {messages.length > 0 && <div className="msgs">{messages.map((m) => <div key={m.id} className={`msg${m.author === "team" ? " mine" : ""}`}><small>{m.author === "team" ? "Team" : "Customer"} <When at={m.created_at} locale="en" /></small>{m.body}</div>)}</div>}
            <Act name="message"><div className="field"><label htmlFor="body">Message to the customer ({o.locale === "ro" ? "Romanian" : "English"})</label><textarea className="input" id="body" name="body" required maxLength={3000} rows={3} /></div><button className="btn">Send message</button></Act>
          </section>
        </div>
        <div className="stack">
          <section className="panel">
            <h2>Request</h2>
            <dl className="sum">
              <div><dt>Customer</dt><dd>{o.email}</dd></div>
              <div><dt>VIN</dt><dd className="mono">{o.vin}</dd></div>
              <div><dt>Reported error</dt><dd style={{ whiteSpace: "pre-wrap", fontWeight: 400 }}>{o.description}</dd></div>
              <div><dt>Platforms</dt><dd>{platforms.map((p) => platformName(p.platform_id) + (p.included ? "" : " (not accepted)")).join(", ")}</dd></div>
              {o.price_cents !== null && <div><dt>Confirmed price</dt><dd>{euro(o.price_cents, "en")}</dd></div>}
              {o.eligibility_basis && <div><dt>Evidence basis (internal)</dt><dd style={{ whiteSpace: "pre-wrap", fontWeight: 400 }}>{o.eligibility_basis}</dd></div>}
              {o.status_note && <div><dt>Last note to the customer</dt><dd style={{ whiteSpace: "pre-wrap", fontWeight: 400 }}>{o.status_note}</dd></div>}
            </dl>
          </section>
          <section className="panel">
            <h2>Documents</h2>
            {docs.length ? <ul className="files">{docs.map((k) => <li key={k.id}><a href={`/api/admin/files/${k.id}`}>{k.name}</a><span className="hint">{KIND[k.kind]}</span></li>)}</ul> : <p className="muted">No documents yet.</p>}
          </section>
          {invoices.length > 0 && <section className="panel"><h2>Payment history</h2><ul className="files">{invoices.map((i) => <li key={i.id}><span>{i.amount} {i.currency}{i.mode === "test" && " (test)"}</span><span className="hint">{i.status}</span></li>)}</ul></section>}
          <section className="panel">
            <h2>Activity log</h2>
            <ol className="log">{orderEvents(o.id).reverse().map((v) => <li key={v.id}><b>{v.type.startsWith("status:") ? `Status: ${STATUS[v.type.slice(7) as keyof typeof STATUS]}` : v.type.replace(/_/g, " ")}</b>{v.detail && `: ${v.detail}`}<div className="hint">{v.actor}, <When at={v.created_at} locale="en" /></div></li>)}</ol>
          </section>
          {emails.length > 0 && <section className="panel"><h2>Emails</h2><ul className="files">{emails.map((m) => <li key={m.id}><span>{m.kind.replace(/_/g, " ")}{m.error && <span className="err"> {m.error}</span>}</span><span className="hint">{m.status.replace(/_/g, " ")}</span></li>)}</ul></section>}
        </div>
      </div>
    </AdminShell>
  );
}
