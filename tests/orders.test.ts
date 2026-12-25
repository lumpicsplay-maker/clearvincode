import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, test } from "node:test";

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "cvc-"));
const O = await import("../lib/orders.ts"), P = await import("../lib/payments.ts"), S = await import("../lib/security.ts");
const { safeLocation } = await import("../lib/analytics.ts"), { PLATFORMS } = await import("../lib/platforms.ts"), { t } = await import("../lib/i18n.ts");

const pdf = [{ name: "a.pdf", mime: "application/pdf", data: Buffer.from("%PDF-1") }];
const base = { vin: "WVWZZZ1JZXW000001", description: "Mileage shown is ten times too high.", platforms: ["carfax", "autodna"], email: "A@Example.com", attested: true, locale: "en" as const };
const ok = { ownership: true, evidence: true, lawful: true, basis: "Invoice of 3 May shows the real mileage.", priceCents: 25000, platforms: ["carfax"] };
const code = (c: string) => (e: unknown) => e instanceof O.AppError && e.code === c;
const get = (id: string) => O.getOrder(id)!;
const reviewed = () => { const o = O.createOrder(base, pdf, pdf); O.approve(o, ok, "adm"); return get(o.id); };
let n = 0;
async function paying() {
  const o = reviewed(); await O.createInvoice(o, "BTC");
  O.submitTxid(get(o.id), O.activeInvoice(o.id)!.id, `TEST-abcdef${n++}`);
  return get(o.id);
}
beforeEach(() => { delete process.env.PAYMENT_MODE; delete process.env.PAYMENT_LIVE_APPROVED; delete process.env.WALLET_BTC; });

test("lists the 24 platforms with unique ids", () => assert.equal(new Set(PLATFORMS.map((p) => p.id)).size, 24));

test("rejects bad requests", () => {
  for (const [k, v] of [["vin", "WVWZZZ1JZXW00000I"], ["vin", "SHORT"], ["description", "short"], ["platforms", []], ["platforms", ["nope"]], ["email", "x"], ["attested", false]] as const)
    assert.equal(O.validateRequest({ ...base, [k]: v }), k);
});

test("approval needs every check, both documents and at least €250", () => {
  const bare = O.createOrder(base, [], []);
  assert.throws(() => O.approve(bare, ok, "adm"), code("docs"));
  const o = O.createOrder(base, pdf, pdf);
  assert.throws(() => O.approve(o, { ...ok, lawful: false }, "adm"), code("checks"));
  assert.throws(() => O.approve(o, { ...ok, basis: "x" }, "adm"), code("basis"));
  assert.throws(() => O.approve(o, { ...ok, priceCents: 24999 }, "adm"), code("price"));
  assert.throws(() => O.approve(o, { ...ok, priceCents: NaN }, "adm"), code("price"));
  assert.equal(get(o.id).status, "review");
  O.approve(o, ok, "adm");
  assert.equal(get(o.id).status, "approved");
  assert.deepEqual(O.orderPlatforms(o.id).map((p) => p.included), [1, 0]);
});

test("no payment before approval; a reference never confirms payment", async () => {
  const o = O.createOrder(base, pdf, pdf);
  await assert.rejects(O.createInvoice(o, "BTC"), code("changed"));
  const p = await paying();
  assert.equal(p.status, "payment_review");
  assert.throws(() => O.confirmPayment(p, O.activeInvoice(p.id)!.id, false, "adm"), code("verify"));
  O.confirmPayment(p, O.activeInvoice(p.id)!.id, true, "adm");
  assert.equal(get(p.id).status, "paid");
});

test("test mode never exposes a wallet and refuses real hashes", async () => {
  process.env.WALLET_BTC = "bc1real"; process.env.PAYMENT_MODE = "live"; // second switch missing
  const o = reviewed(); await O.createInvoice(o, "BTC");
  const inv = O.activeInvoice(o.id)!;
  assert.equal(inv.mode, "test"); assert.equal(inv.address, P.TEST_ADDRESS);
  assert.throws(() => O.submitTxid(get(o.id), inv.id, "a".repeat(64)), code("txid"));
  process.env.PAYMENT_LIVE_APPROVED = "yes"; // a test invoice cannot be settled in live mode
  assert.throws(() => O.submitTxid(get(o.id), inv.id, "TEST-abcdefgh"), code("changed"));
  assert.deepEqual(P.enabledCurrencies().map((c) => c.id), ["BTC"]);
  assert.equal(P.normalizeTxid(P.currency("BTC")!, "live", "TEST-abcdefgh"), null);
});

test("a transaction cannot pay twice, but can be resent after rejection", async () => {
  const p = await paying(), inv = O.activeInvoice(p.id)!, other = reviewed();
  await O.createInvoice(other, "BTC");
  assert.throws(() => O.submitTxid(get(other.id), O.activeInvoice(other.id)!.id, inv.txid!), code("txid_used"));
  O.rejectPayment(p, inv.id, "Amount too low", "adm");
  assert.equal(get(p.id).status, "approved");
  await O.createInvoice(get(p.id), "BTC");
  O.submitTxid(get(p.id), O.activeInvoice(p.id)!.id, inv.txid!);
  assert.equal(get(p.id).status, "payment_review");
});

test("a stale tab cannot pay a replaced invoice", async () => {
  const o = reviewed(); await O.createInvoice(o, "BTC");
  const old = O.activeInvoice(o.id)!.id; await O.createInvoice(o, "ETH");
  assert.throws(() => O.submitTxid(get(o.id), old, "TEST-stale-tab"), code("changed"));
});

test("stages move one at a time and completion needs a report", async () => {
  const p = await paying();
  assert.throws(() => O.advance(p, "investigating", "", "adm"), code("changed"));
  O.confirmPayment(p, O.activeInvoice(p.id)!.id, true, "adm");
  assert.throws(() => O.advance(get(p.id), "correcting", "", "adm"), code("changed"));
  O.advance(get(p.id), "investigating", "", "adm");
  O.advance(get(p.id), "correcting", "", "adm");
  assert.throws(() => O.advance(get(p.id), "completed", "", "adm"), code("report"));
  O.addReport(get(p.id), pdf, "adm");
  const stale = get(p.id);
  O.advance(stale, "completed", "", "adm");
  assert.equal(get(p.id).status, "completed");
  assert.throws(() => O.advance(stale, "completed", "", "adm"), code("changed"));
});

test("order links cannot be forged and passwords are checked", () => {
  const tok = S.orderToken("abc");
  assert.equal(S.orderIdFromToken(tok), "abc");
  assert.equal(S.orderIdFromToken(tok.replace("abc", "abd")), null);
  assert.equal(S.orderIdFromToken("abc."), null);
  const h = S.hashPassword("correct horse");
  assert.ok(S.checkPassword("correct horse", h)); assert.ok(!S.checkPassword("wrong", h));
});

test("amounts round up", () => { assert.equal(P.cryptoAmount(25000, 50000, 8), "0.00500000"); assert.equal(P.cryptoAmount(25000, 0.9, 2), "277.78"); });

test("analytics addresses never carry a VIN, email or unknown page", () => {
  const f = (p: string, q = "") => safeLocation("https://x.eu", p, q);
  assert.equal(f("/ro", "?utm_source=google&gclid=Abc_1-2&email=a@b.co&t=secret"), "https://x.eu/ro?utm_source=google&gclid=Abc_1-2");
  assert.equal(f("/", "?utm_term=WVWZZZ1JZXW000001"), "https://x.eu/");
  assert.equal(f("/", "?utm_term=me@x.eu"), "https://x.eu/");
  assert.equal(f("/admin/orders/123"), "https://x.eu/other");
});

test("both languages have the same texts", () => {
  const keys = (o: object, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [p + k]));
  assert.deepEqual(keys(t("ro")), keys(t("en")));
});
