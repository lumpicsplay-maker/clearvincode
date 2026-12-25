import crypto from "node:crypto";
import { MIN_PRICE_CENTS, paymentMode } from "./config.ts";
import { all, one, run, tx } from "./db.ts";
import { saveFiles, type CheckedFile } from "./files.ts";
import { cryptoAmount, currency, eurRate, normalizeTxid, walletFor } from "./payments.ts";
import { isPlatform } from "./platforms.ts";
import type { Locale } from "./i18n.ts";

export type Status = "review" | "info_needed" | "declined" | "approved" | "payment_review" | "paid" | "investigating" | "correcting" | "completed";
export type Order = {
  id: string; ref: string; customer_id: string; email: string; locale: Locale; vin: string; description: string; status: Status;
  price_cents: number | null; status_note: string; eligibility_basis: string; attested_at: number; created_at: number; updated_at: number;
};
export type Doc = { id: string; order_id: string; kind: "evidence" | "ownership" | "report"; name: string; mime: string; size: number; created_at: number };
export type Invoice = {
  id: string; order_id: string; mode: "test" | "live"; currency: string; amount: string; eur_cents: number; rate: string; address: string;
  status: "open" | "replaced" | "review" | "confirmed" | "rejected"; txid: string | null; late: number; created_at: number; expires_at: number; submitted_at: number | null;
};
export type Message = { id: number; author: "customer" | "team"; body: string; created_at: number };
export type Event = { id: number; actor: string; type: string; detail: string; created_at: number };

/** Error codes are shown through the dictionaries / admin labels. */
export class AppError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}

/** The four customer-visible tracking stages, in order. */
export const STAGES: Status[] = ["paid", "investigating", "correcting", "completed"];
const INVOICE_MINUTES = 60;

const SELECT = "SELECT o.*, c.email FROM orders o JOIN customers c ON c.id = o.customer_id";
export const getOrder = (id: string) => one<Order>(`${SELECT} WHERE o.id = ?`, id);
export const findOrder = (ref: string, email: string) =>
  one<Order>(`${SELECT} WHERE o.ref = ? AND c.email = ?`, ref.trim().toUpperCase(), email.trim().toLowerCase());
export const orderPlatforms = (id: string) => all<{ platform_id: string; included: number }>("SELECT platform_id, included FROM order_platforms WHERE order_id = ? ORDER BY rowid", id);
export const orderDocs = (id: string) => all<Doc>("SELECT * FROM documents WHERE order_id = ? ORDER BY created_at", id);
export const orderMessages = (id: string) => all<Message>("SELECT * FROM messages WHERE order_id = ? ORDER BY id", id);
export const orderEvents = (id: string) => all<Event>("SELECT * FROM events WHERE order_id = ? ORDER BY id", id);
export const orderInvoices = (id: string) => all<Invoice>("SELECT * FROM invoices WHERE order_id = ? ORDER BY created_at DESC, rowid DESC", id);
export const activeInvoice = (id: string) => one<Invoice>("SELECT * FROM invoices WHERE order_id = ? AND status IN ('open','review','confirmed')", id);

export function log(orderId: string, actor: string, type: string, detail = "") {
  run("INSERT INTO events (order_id, actor, type, detail, created_at) VALUES (?,?,?,?,?)", orderId, actor, type, detail, Date.now());
}

/** Moves the order only if it is still where the caller believes it is. */
function move(id: string, from: Status[], to: Status, actor: string, note = "") {
  const n = run(
    `UPDATE orders SET status = ?, status_note = ?, updated_at = ? WHERE id = ? AND status IN (${from.map(() => "?").join(",")})`,
    to, note, Date.now(), id, ...from,
  );
  if (!n) throw new AppError("changed");
  log(id, actor, `status:${to}`, note);
}

export const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
export const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;
export type NewRequest = { vin: string; description: string; platforms: string[]; email: string; attested: boolean; locale: Locale };

export function validateRequest(r: NewRequest): string | null {
  if (!VIN_RE.test(r.vin)) return "vin";
  if (r.description.length < 20 || r.description.length > 3000) return "description";
  if (!r.platforms.length || !r.platforms.every(isPlatform)) return "platforms";
  if (r.email.length > 200 || !EMAIL_RE.test(r.email)) return "email";
  if (!r.attested) return "attested";
  return null;
}

const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newRef = () => "CV-" + Array.from({ length: 8 }, () => REF_CHARS[crypto.randomInt(REF_CHARS.length)]).join("");

export function createOrder(r: NewRequest, evidence: CheckedFile[], ownership: CheckedFile[]): Order {
  const bad = validateRequest(r);
  if (bad) throw new AppError(bad);
  const id = crypto.randomUUID(), now = Date.now(), email = r.email.toLowerCase();
  tx(() => {
    run("INSERT INTO customers VALUES (?,?,?,?) ON CONFLICT(email) DO NOTHING", crypto.randomUUID(), email, r.locale, now);
    const customer = one<{ id: string }>("SELECT id FROM customers WHERE email = ?", email)!;
    run(
      "INSERT INTO orders (id, ref, customer_id, locale, vin, description, status, attested_at, created_at, updated_at) VALUES (?,?,?,?,?,?,'review',?,?,?)",
      id, newRef(), customer.id, r.locale, r.vin, r.description, now, now, now,
    );
    for (const p of new Set(r.platforms)) run("INSERT INTO order_platforms (order_id, platform_id) VALUES (?,?)", id, p);
    saveFiles(id, "evidence", evidence);
    saveFiles(id, "ownership", ownership);
    log(id, "customer", "created");
  });
  return getOrder(id)!;
}

export function addDocuments(o: Order, evidence: CheckedFile[], ownership: CheckedFile[]) {
  if (!evidence.length && !ownership.length) throw new AppError("files");
  if (o.status !== "review" && o.status !== "info_needed") throw new AppError("changed");
  if (orderDocs(o.id).length + evidence.length + ownership.length > 30) throw new AppError("files");
  tx(() => {
    saveFiles(o.id, "evidence", evidence);
    saveFiles(o.id, "ownership", ownership);
    log(o.id, "customer", "documents_added", String(evidence.length + ownership.length));
    if (o.status === "info_needed") move(o.id, ["info_needed"], "review", "customer");
  });
}

export function addMessage(o: Order, author: "customer" | "team", raw: string, actor: string = author) {
  const body = raw.trim();
  if (!body || body.length > 3000) throw new AppError("message");
  tx(() => {
    run("INSERT INTO messages (order_id, author, body, created_at) VALUES (?,?,?,?)", o.id, author, body, Date.now());
    run("UPDATE orders SET updated_at = ? WHERE id = ?", Date.now(), o.id);
    log(o.id, actor, "message");
    if (author === "customer" && o.status === "info_needed") move(o.id, ["info_needed"], "review", "customer");
  });
}

/* ---------- payment ---------- */

export async function createInvoice(o: Order, currencyId: string): Promise<void> {
  const c = currency(currencyId);
  const address = c && walletFor(c);
  if (!c || !address) throw new AppError("currency");
  if (o.status !== "approved" || !o.price_cents) throw new AppError("changed");
  let rate: number;
  try { rate = await eurRate(c); } catch { throw new AppError("rate"); }
  const now = Date.now();
  tx(() => {
    const fresh = getOrder(o.id);
    if (fresh?.status !== "approved" || !fresh.price_cents) throw new AppError("changed");
    run("UPDATE invoices SET status = 'replaced' WHERE order_id = ? AND status = 'open'", o.id);
    run(
      "INSERT INTO invoices (id, order_id, mode, currency, amount, eur_cents, rate, address, status, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?,'open',?,?)",
      crypto.randomUUID(), o.id, paymentMode(), c.id, cryptoAmount(fresh.price_cents, rate, c.decimals), fresh.price_cents, String(rate), address, now, now + INVOICE_MINUTES * 60_000,
    );
    log(o.id, "customer", "invoice_created", `${c.id} (${paymentMode()})`);
  });
}

/** A reference only asks for review. Nothing here can mark an order as paid. */
export function submitTxid(o: Order, invoiceId: string, raw: string) {
  const inv = activeInvoice(o.id);
  // The form names its invoice, so a stale tab cannot attach a payment to a newer one.
  if (o.status !== "approved" || !inv || inv.status !== "open" || inv.id !== invoiceId) throw new AppError("changed");
  // An invoice made in test mode can never be settled after switching to live, or the reverse.
  if (inv.mode !== paymentMode()) throw new AppError("changed");
  const txid = normalizeTxid(currency(inv.currency)!, inv.mode, raw);
  if (!txid) throw new AppError("txid");
  const now = Date.now();
  tx(() => {
    if (one("SELECT 1 FROM invoices WHERE txid = ? AND status <> 'rejected'", txid)) throw new AppError("txid_used");
    run("UPDATE invoices SET status = 'review', txid = ?, submitted_at = ?, late = ? WHERE id = ?", txid, now, now > inv.expires_at ? 1 : 0, inv.id);
    move(o.id, ["approved"], "payment_review", "customer");
  });
}

/* ---------- administrator actions ---------- */

export type Approval = { ownership: boolean; evidence: boolean; lawful: boolean; basis: string; priceCents: number; platforms: string[] };
export function approve(o: Order, a: Approval, admin: string) {
  if (!a.ownership || !a.evidence || !a.lawful) throw new AppError("checks");
  if (a.basis.trim().length < 20) throw new AppError("basis");
  if (!Number.isInteger(a.priceCents) || a.priceCents < MIN_PRICE_CENTS || a.priceCents > 10_000_000) throw new AppError("price");
  const kinds = new Set(orderDocs(o.id).map((d) => d.kind));
  if (!kinds.has("evidence") || !kinds.has("ownership")) throw new AppError("docs");
  const requested = orderPlatforms(o.id).map((p) => p.platform_id);
  const keep = requested.filter((p) => a.platforms.includes(p));
  if (!keep.length) throw new AppError("platforms");
  tx(() => {
    move(o.id, ["review", "info_needed"], "approved", admin);
    run("UPDATE orders SET price_cents = ?, eligibility_basis = ? WHERE id = ?", a.priceCents, a.basis.trim(), o.id);
    for (const p of requested) run("UPDATE order_platforms SET included = ? WHERE order_id = ? AND platform_id = ?", keep.includes(p) ? 1 : 0, o.id, p);
    log(o.id, admin, "eligibility_verified", a.basis.trim());
  });
}
const needNote = (n: string) => { const t = n.trim(); if (t.length < 5 || t.length > 2000) throw new AppError("note"); return t; };
export const requestInfo = (o: Order, note: string, admin: string) => tx(() => move(o.id, ["review"], "info_needed", admin, needNote(note)));
export const decline = (o: Order, note: string, admin: string) => tx(() => move(o.id, ["review", "info_needed"], "declined", admin, needNote(note)));

export function confirmPayment(o: Order, invoiceId: string, verified: boolean, admin: string) {
  if (!verified) throw new AppError("verify");
  decideInvoice(o, invoiceId, "confirmed", "paid", "", admin);
}
export const rejectPayment = (o: Order, invoiceId: string, note: string, admin: string) =>
  decideInvoice(o, invoiceId, "rejected", "approved", needNote(note), admin);
function decideInvoice(o: Order, invoiceId: string, to: "confirmed" | "rejected", status: Status, note: string, admin: string) {
  tx(() => {
    if (!run("UPDATE invoices SET status = ?, decided_at = ?, decided_by = ? WHERE id = ? AND order_id = ? AND status = 'review'", to, Date.now(), admin, invoiceId, o.id)) throw new AppError("changed");
    move(o.id, ["payment_review"], status, admin, note);
  });
}

/** Paid work moves exactly one stage at a time, and back only with a reason. */
export function advance(o: Order, to: string, note: string, admin: string) {
  const i = STAGES.indexOf(o.status), next = STAGES[i + 1];
  if (i < 0 || !next || next !== to) throw new AppError("changed");
  if (note.length > 2000) throw new AppError("note");
  if (next === "completed" && !orderDocs(o.id).some((d) => d.kind === "report")) throw new AppError("report");
  tx(() => move(o.id, [o.status], next, admin, note.trim()));
}
export function stepBack(o: Order, note: string, admin: string) {
  const i = STAGES.indexOf(o.status);
  if (i < 1) throw new AppError("changed");
  tx(() => move(o.id, [o.status], STAGES[i - 1], admin, needNote(note)));
}
export function addReport(o: Order, files: CheckedFile[], admin: string) {
  if (!files.length) throw new AppError("report_file");
  if (STAGES.indexOf(o.status) < 1) throw new AppError("changed");
  tx(() => { saveFiles(o.id, "report", files); log(o.id, admin, "report_uploaded", files.map((f) => f.name).join(", ")); });
}
