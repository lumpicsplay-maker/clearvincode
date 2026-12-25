// Full journey in a browser against a running TEST-mode server.
// BASE, ADMIN_EMAIL, ADMIN_PASSWORD and optionally SHOTS (a folder) come from the environment.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
let pw; try { pw = await import("playwright"); } catch { pw = createRequire("/")("playwright"); }
const { chromium, devices } = pw.default ?? pw;
const B = process.env.BASE || "http://localhost:3000", SHOTS = process.env.SHOTS;
const PDF = (name) => ({ name, mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test document") });
const browser = await chromium.launch(), problems = [];
const watch = (p, who) => { p.on("console", (m) => m.type() === "error" && problems.push(`${who}: ${m.text()}`)); p.on("pageerror", (e) => problems.push(`${who}: ${e}`)); p.on("dialog", (d) => d.accept()); };
const { defaultBrowserType: _, ...iphone } = devices["iPhone 13"];
const cctx = await browser.newContext(iphone), c = await cctx.newPage(); watch(c, "customer");
const actx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 }), a = await actx.newPage(); watch(a, "admin");
const shot = async (p, n) => { if (SHOTS) { await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true }); } };
const noOverflow = async (p, n) => assert.ok(await p.evaluate((w) => document.documentElement.scrollWidth <= w, p.viewportSize().width), `sideways scroll on ${n}`);

for (const lang of ["", "/ro"]) {
  await c.goto(B + (lang || "/")); await c.waitForLoadState("networkidle"); await noOverflow(c, lang || "/"); await shot(c, `home-mobile${lang ? "-ro" : ""}`);
  assert.equal(await c.locator('input[name="platforms"]').count(), 24);
}
await c.goto(B); await c.waitForLoadState("networkidle");
await c.getByRole("button", { name: "Continue" }).click();
assert.equal(await c.locator(".err").count(), 5, "all empty fields are reported");
await shot(c, "form-errors");
await c.locator("#vin").fill("wvwzzz1jzxw000001");
assert.equal(await c.locator("#vin").inputValue(), "WVWZZZ1JZXW000001");
await c.locator("#description").fill("CARFAX shows 184,000 km on 3 May 2023. My service invoice from that day shows 84,000 km.");
for (const p of ["CARFAX", "AutoCheck", "carVertical"]) await c.locator(".chip", { hasText: p }).click();
await c.locator("#email").fill("customer@example.com");
await c.locator('input[name="attested"]').check();
assert.equal(await c.locator(".err").count(), 0, "errors clear once fixed");
assert.equal(await c.locator(".plate").evaluate((e) => e.scrollLeft), 0);
await shot(c, "form-filled");
await c.getByRole("button", { name: "Continue" }).click();
await c.waitForURL("**/order"); await noOverflow(c, "order"); await shot(c, "order-1-review");
const ref = (await c.locator(".panel.lead .mono").textContent()).trim();

// a stranger sees nothing
const s = await (await browser.newContext()).newPage(); await s.goto(`${B}/order`); assert.match(s.url(), /\/track$/);
await s.goto(`${B}/admin/customers`); assert.match(s.url(), /\/admin\/login$/);

await a.goto(`${B}/admin`); await a.fill("#email", process.env.ADMIN_EMAIL); await a.fill("#password", "wrong"); await a.click("button");
await a.getByText("Wrong email or password").waitFor();
await a.fill("#email", process.env.ADMIN_EMAIL); await a.fill("#password", process.env.ADMIN_PASSWORD); await a.click("button");
await a.getByRole("link", { name: ref }).click(); await a.waitForURL("**/orders/*");
assert.ok(await a.getByRole("button", { name: "Approve and request payment" }).isDisabled(), "approval blocked without documents");

await c.setInputFiles('input[name="evidence"]', { name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("<script>") });
await c.getByRole("button", { name: "Send documents" }).click(); await c.getByText("Use PDF, JPG or PNG").waitFor();
await c.setInputFiles('input[name="evidence"]', PDF("service-invoice.pdf")); await c.setInputFiles('input[name="ownership"]', PDF("registration.pdf"));
await c.getByRole("button", { name: "Send documents" }).click(); await c.getByText("Documents received.").waitFor();

await a.reload();
for (const n of ["ownership", "evidence", "lawful"]) await a.check(`input[name="${n}"]`);
await a.fill("#basis", "Service invoice of 3 May 2023 shows 84,000 km; CARFAX entry has an extra digit.");
await a.locator(".chip", { hasText: "AutoCheck" }).click();
await shot(a, "admin-1-eligibility");
await a.getByRole("button", { name: "Approve and request payment" }).click(); await a.getByText("Saved.").waitFor();

await c.goto(`${B}/order`); await shot(c, "order-2-method");
await c.locator(".coin", { hasText: "BTC" }).click();
await c.getByRole("button", { name: "Show payment details" }).click(); await c.getByText("Do not send real funds").waitFor();
assert.match(await c.locator("#pay").innerText(), /TEST-MODE-DO-NOT-SEND-FUNDS/);
await noOverflow(c, "payment"); await shot(c, "order-3-payment");
await c.getByRole("button", { name: "Simulate payment" }).click(); await c.getByRole("heading", { name: "We’re verifying your payment" }).waitFor();
await shot(c, "order-4-verifying");

await a.reload(); await shot(a, "admin-2-payment"); await a.check('input[name="verified"]');
await a.getByRole("button", { name: "Confirm payment" }).click(); await a.getByText("Saved.").waitFor();
await a.getByRole("button", { name: /Move to “Investigating”/ }).click(); await a.getByText("Status: Investigating").waitFor();
await a.fill("#body", "We found the CARFAX entry and are preparing the correction file."); await a.getByRole("button", { name: "Send message" }).click();
await a.getByRole("button", { name: /Move to “Corrections/ }).click(); await a.getByText("Status: Corrections in progress").waitFor();
await c.goto(`${B}/order`); await shot(c, "order-5-tracking");
assert.equal(await c.getByText("Download final report").count(), 0);
await a.getByRole("button", { name: /Move to “Completed”/ }).click(); await a.getByText("Upload the final report before").waitFor();
await a.getByText("Upload final report", { exact: true }).click(); await a.setInputFiles("#report", PDF("final-report.pdf")); await a.getByRole("button", { name: "Upload report" }).click(); await a.getByText("Saved.").waitFor();
await a.getByRole("button", { name: /Move to “Completed”/ }).click(); await a.getByText("Status: Completed").waitFor();
await shot(a, "admin-3-order");
await c.goto(`${B}/order`); await shot(c, "order-6-completed");
const [dl] = await Promise.all([c.waitForEvent("download"), c.getByText("Download final report").click()]);
assert.equal(dl.suggestedFilename(), "final-report.pdf");
await a.goto(`${B}/admin?s=all`); await shot(a, "admin-4-list"); await a.goto(`${B}/admin/customers`); await a.getByText("customer@example.com").waitFor();

const ids = await s.request.post(`${B}/api/requests`, { headers: { origin: "https://evil.example" }, multipart: { vin: "x" } }); assert.equal(ids.status(), 403, "cross-site post refused");
const d = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); watch(d, "desktop");
await d.goto(B); await d.waitForLoadState("networkidle"); await shot(d, "home-desktop");
const missing = await d.request.get(`${B}/nope`); assert.equal(missing.status(), 404);
await browser.close();
assert.deepEqual(problems, []);
console.log("Full journey passed:", ref);
