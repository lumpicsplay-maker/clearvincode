import path from "node:path";

export const MIN_PRICE_CENTS = 25000;
export const siteUrl = () => (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
export const secureCookies = () => siteUrl().startsWith("https://");
export const dataDir = () => path.resolve(/* turbopackIgnore: true */ process.env.DATA_DIR || "./data");
export const allowIndexing = () => process.env.ALLOW_INDEXING === "yes";
export const contact = () => ({
  telegram: process.env.CONTACT_TELEGRAM || "clearvincode",
  email: process.env.CONTACT_EMAIL || "",
});

/**
 * Real payments need two independent switches, so a single mistaken setting
 * can never start collecting funds. Anything else is the test environment.
 */
export const paymentMode = (): "test" | "live" =>
  process.env.PAYMENT_MODE === "live" && process.env.PAYMENT_LIVE_APPROVED === "yes" ? "live" : "test";
