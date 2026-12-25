"use client";
import { useEffect, useState } from "react";

export function Copy({ text, show, label, copy, copied }: { text: string; show?: string; label: string; copy: string; copied: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="copy">
      <output className="mono" aria-label={label}>{show ?? text}</output>
      <button type="button" className="btn small" onClick={async () => {
        try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1800); } catch { /* the text stays selectable */ }
      }}><span aria-live="polite">{ok ? copied : copy}</span></button>
    </div>
  );
}

/** Rendered in the reader's own time zone, which only the browser knows. */
export function When({ at, locale }: { at: number; locale: string }) {
  const [s, setS] = useState("");
  useEffect(() => setS(new Date(at).toLocaleString(locale === "ro" ? "ro-RO" : "en-GB", { dateStyle: "medium", timeStyle: "short" })), [at, locale]);
  return <time dateTime={new Date(at).toISOString()}>{s || "\u00a0"}</time>;
}

export function Confirm({ text, className = "btn small", children }: { text: string; className?: string; children: React.ReactNode }) {
  return <button className={className} onClick={(e) => { if (!confirm(text)) e.preventDefault(); }}>{children}</button>;
}
