// Proves what leaves the browser. Needs a server BUILT with GA_MEASUREMENT_ID and GOOGLE_ADS_ID set.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
let pw; try { pw = await import("playwright"); } catch { pw = createRequire("/")("playwright"); }
const { chromium } = pw.default ?? pw;
const B = process.env.BASE, VIN = "WVWZZZ1JZXW000001", EMAIL = "secret.person@example.com";
const b = await chromium.launch(), ctx = await b.newContext(), out = [];
// Google's script is replaced by one that reports everything our code hands to it, plus what it could read.
await ctx.route((u) => !u.href.startsWith(B), async (r) => {
  out.push(r.request().url());
  if (r.request().url().includes("gtag/js")) return r.fulfill({ contentType: "text/javascript", body: "window.__frame=document.documentElement.outerHTML.replace(/<script[^]*<\\/script>/g,'')" });
  return r.abort();
});
const p = await ctx.newPage();
await p.goto(`${B}/?utm_source=google&utm_term=${VIN}&email=${EMAIL}`); await p.waitForLoadState("networkidle");
assert.equal(out.length, 0, "nothing is loaded before consent");
await p.getByRole("button", { name: "Allow" }).click(); await p.locator("iframe").waitFor({ state: "attached" }); await p.waitForTimeout(800);
const layer = () => p.frames().find((f) => f.url().endsWith("/analytics-frame")).evaluate(() => JSON.stringify(window.dataLayer.map((a) => Array.from(a))));
await p.fill("#vin", VIN); await p.fill("#email", EMAIL); await p.fill("#description", "Mileage is wrong by exactly one digit."); await p.locator(".chip").first().click(); await p.check('input[name="attested"]');
await p.waitForTimeout(200); const home = await layer();
await p.getByRole("button", { name: "Continue" }).click(); await p.waitForURL("**/order"); await p.waitForTimeout(1000);
const order = await layer(), ref = await p.locator(".panel.lead .mono").innerText();
assert.match(home, /page_view/); assert.match(home, /request_started/); assert.match(home, /utm_source=google/);
assert.match(order, /"request_submitted"/); assert.match(order, /"conversion",\{"send_to":"AW-123\/abc"/);
for (const s of [home, order, ...out]) for (const x of [VIN, EMAIL, ref, "digit"]) assert.ok(!s.includes(x), `leaked ${x}`);
assert.ok(out.every((u) => u.startsWith("https://www.googletagmanager.com/gtag/js")), out.join());
assert.equal(await p.evaluate(() => typeof window.dataLayer), "undefined", "no Google code in the customer page");
await p.reload(); await p.waitForTimeout(600); assert.ok(!(await layer()).includes("request_submitted"), "conversion counted once");
await b.close(); console.log("Analytics isolation passed");
