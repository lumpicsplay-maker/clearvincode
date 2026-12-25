"use client";
import { useRef, useState } from "react";
import { track } from "@/components/Analytics.tsx";
import { FileField } from "@/components/FileField.tsx";
import type { Dict, Locale } from "@/lib/i18n.ts";
import { PLATFORMS } from "@/lib/platforms.ts";

const ORDER = ["vin", "description", "platforms", "email", "files", "attested"];

export function RequestForm({ locale, d, errors }: { locale: Locale; d: Dict["form"]; errors: Record<string, string> }) {
  const [vin, setVin] = useState("");
  const [count, setCount] = useState(0);
  const [err, setErr] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const started = useRef(false), form = useRef<HTMLFormElement>(null);
  const bad = (k: string) => err.includes(k);
  const msg = (k: string) => bad(k) && <p className="err" id={`${k}-e`}>{errors[k]}</p>;

  function show(list: string[]) {
    setErr(list);
    const first = ORDER.find((k) => list.includes(k));
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first === "files" ? "evidence" : first}"]`)?.focus();
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), list: string[] = [];
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) list.push("vin");
    if (String(f.get("description")).trim().length < 20) list.push("description");
    if (!f.getAll("platforms").length) list.push("platforms");
    if (!/^\S+@\S+\.\S{2,}$/.test(String(f.get("email")).trim())) list.push("email");
    if (!f.get("attested")) list.push("attested");
    const files = ["evidence", "ownership"].map((k) => f.getAll(k) as File[]);
    if (files.some((x) => x.length > 5 || x.some((y) => y.size > 10 * 1024 * 1024)) || files.flat().reduce((a, x) => a + x.size, 0) > 44 * 1024 * 1024) list.push("files");
    show(list);
    if (list.length) return;
    setBusy(true);
    try {
      const r = await fetch("/api/requests", { method: "POST", body: f });
      const j = await r.json().catch(() => ({ error: "server" }));
      if (r.ok && j.next) { location.assign(j.next); return; }
      show([j.error in errors ? j.error : "server"]);
    } catch {
      show(["network"]);
    }
    setBusy(false);
  }
  const general = err.find((k) => !ORDER.includes(k));

  return (
    <form ref={form} className="card form" id="request" onSubmit={submit} noValidate
      onChange={(e) => { const k = (e.target as unknown as HTMLInputElement).name; setErr((x) => x.filter((v) => v !== (k === "evidence" || k === "ownership" ? "files" : k) && ORDER.includes(v))); if (!started.current) { started.current = true; track("request_started"); } }}>
      <h2>{d.title}</h2>
      <input type="hidden" name="locale" value={locale} />
      <div className="vh" aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>

      <div className="field">
        <div className="row"><label className="lab" htmlFor="vin">{d.vin}</label><span className="hint">{vin.length} {d.vinCount}</span></div>
        <div className={`plate${bad("vin") ? " bad" : ""}`} style={{ "--n": vin.length } as React.CSSProperties}>
          <i /><i className="on" />
          <input id="vin" name="vin" value={vin} maxLength={40} placeholder="WVWZZZ1JZXW000001" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            aria-invalid={bad("vin")} aria-describedby="vin-h vin-e"
            onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))} />
        </div>
        {msg("vin") || <p className="hint" id="vin-h">{d.vinHelp}</p>}
      </div>

      <div className="field">
        <label htmlFor="description">{d.description}</label>
        <textarea className="input" id="description" name="description" maxLength={3000} rows={4} aria-invalid={bad("description")} aria-describedby="description-h description-e" />
        {msg("description")}
        <p className="hint" id="description-h">{d.descriptionHint}</p>
      </div>

      <fieldset className="field" aria-describedby="platforms-e" onChange={(e) => setCount(e.currentTarget.querySelectorAll("input:checked").length)}>
        <legend className="vh">{d.platforms}</legend>
        <div className="row"><span className="lab" aria-hidden="true">{d.platforms}</span><span className="hint" aria-live="polite">{count ? `${count} ${d.selected}` : ""}</span></div>
        {msg("platforms") || <p className="hint">{d.platformsHelp}</p>}
        {(["us", "eu"] as const).map((r) => (
          <div key={r} role="group" aria-label={d[r]}>
            <p className="region" style={{ marginBottom: 7 }}>{d[r]}</p>
            <div className="chips">
              {PLATFORMS.filter((p) => p.region === r).map((p) => (
                <label className="chip" key={p.id}><input type="checkbox" name="platforms" value={p.id} /><span>{p.name}</span></label>
              ))}
            </div>
          </div>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor="email">{d.email}</label>
        <input className="input" id="email" name="email" type="email" inputMode="email" autoComplete="email" maxLength={200} aria-invalid={bad("email")} aria-describedby="email-h email-e" />
        {msg("email") || <p className="hint" id="email-h">{d.emailHelp}</p>}
      </div>

      <details className="docs">
        <summary>{d.docs}<span className="hint">{d.docsHelp}</span></summary>
        <div>
          <FileField name="evidence" label={d.evidence} help={d.evidenceHelp} d={d} />
          <FileField name="ownership" label={d.ownership} help={d.ownershipHelp} d={d} />
          <p className="hint">{d.fileRule}</p>
        </div>
      </details>
      {msg("files")}

      <div className="field">
        <label className="check"><input type="checkbox" name="attested" value="yes" aria-invalid={bad("attested")} aria-describedby="attested-e" /><span>{d.attest}</span></label>
        {msg("attested")}
      </div>

      <div className="field">
        {general && <p className="err" role="alert">{errors[general]}</p>}
        <button className="btn wide" disabled={busy}>{busy ? d.sending : d.submit}</button>
        <p className="hint" style={{ textAlign: "center" }}>{d.next}</p>
      </div>
    </form>
  );
}
