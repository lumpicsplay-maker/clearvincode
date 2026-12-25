"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { safeLocation, type EventName } from "@/lib/analytics.ts";
import type { Dict } from "@/lib/i18n.ts";

const KEY = "cvc_analytics";
let queue: { event: EventName; page: string }[] = [];
let frame: HTMLIFrameElement | null = null, ready = false, landing = "";

export function track(event: EventName) {
  if (typeof window === "undefined" || localStorage.getItem(KEY) !== "yes") return;
  // Campaign tags belong to the landing address and stay with the visit.
  landing ||= location.search;
  const msg = { event, page: safeLocation(location.origin, location.pathname, landing) };
  if (ready) frame?.contentWindow?.postMessage(msg, location.origin);
  else queue.push(msg);
}

/** Sends an event once per device for `id`; the id itself stays on the device. */
export function TrackOnce({ event, id }: { event: EventName; id: string }) {
  useEffect(() => {
    const k = `cvc_e_${event}_${id}`;
    if (!localStorage.getItem(k)) { localStorage.setItem(k, "1"); track(event); }
  }, [event, id]);
  return null;
}

export function ConsentReset({ label }: { label: string }) {
  return <button className="btn ghost" onClick={() => { localStorage.removeItem(KEY); location.reload(); }}>{label}</button>;
}

export function Analytics({ d }: { d: Dict["consent"] }) {
  const [choice, setChoice] = useState<string | null>("unknown");
  const path = usePathname();
  useEffect(() => setChoice(localStorage.getItem(KEY)), []);
  useEffect(() => { if (choice === "yes") track("page_view"); }, [choice, path]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data !== "analytics-ready" || e.source !== frame?.contentWindow) return;
      ready = true;
      queue.forEach((m) => frame?.contentWindow?.postMessage(m, location.origin));
      queue = [];
    };
    const click = (e: MouseEvent) => { if ((e.target as Element).closest?.("[data-contact]")) track("contact_click"); };
    addEventListener("message", on);
    addEventListener("click", click);
    return () => { removeEventListener("message", on); removeEventListener("click", click); };
  }, []);
  const choose = (v: string) => { localStorage.setItem(KEY, v); setChoice(v); };
  if (choice === "yes") return <iframe ref={(el) => { frame = el; }} src="/analytics-frame" title="Analytics" hidden aria-hidden="true" tabIndex={-1} />;
  if (choice !== null) return null;
  return (
    <aside className="consent" aria-label="Cookies">
      <p>{d.text}</p>
      <div><button className="btn small" onClick={() => choose("yes")}>{d.yes}</button><button className="btn small" onClick={() => choose("no")}>{d.no}</button></div>
    </aside>
  );
}
