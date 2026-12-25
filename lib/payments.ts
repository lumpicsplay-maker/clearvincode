import { paymentMode } from "./config.ts";

export type Currency = "USDT" | "BTC" | "ETH" | "LTC";
type Def = { id: Currency; label: string; network: string; decimals: number; pair: string; env: string; txid: RegExp; testRate: number; explorer: string };

const HEX64 = /^[0-9a-f]{64}$/;
export const CURRENCIES: Def[] = [
  { id: "USDT", label: "USDT", network: "TRON (TRC20)", decimals: 2, pair: "USDTEUR", env: "WALLET_USDT_TRC20", txid: HEX64, testRate: 0.9, explorer: "https://tronscan.org/#/transaction/" },
  { id: "BTC", label: "BTC", network: "Bitcoin", decimals: 8, pair: "XBTEUR", env: "WALLET_BTC", txid: HEX64, testRate: 50000, explorer: "https://mempool.space/tx/" },
  { id: "ETH", label: "ETH", network: "Ethereum", decimals: 6, pair: "ETHEUR", env: "WALLET_ETH", txid: /^0x[0-9a-f]{64}$/, testRate: 1500, explorer: "https://etherscan.io/tx/" },
  { id: "LTC", label: "LTC", network: "Litecoin", decimals: 8, pair: "LTCEUR", env: "WALLET_LTC", txid: HEX64, testRate: 40, explorer: "https://litecoinspace.org/tx/" },
];
export const currency = (id: string) => CURRENCIES.find((c) => c.id === id);
export const TEST_ADDRESS = "TEST-MODE-DO-NOT-SEND-FUNDS";
export const TEST_TXID = /^test-[a-z0-9-]{6,40}$/;

export const walletFor = (c: Def) => (paymentMode() === "test" ? TEST_ADDRESS : (process.env[c.env] || "").trim());
export const enabledCurrencies = () => CURRENCIES.filter((c) => walletFor(c));

/** Test invoices accept only TEST- references; live ones accept only real hashes. */
export const normalizeTxid = (c: Def, mode: "test" | "live", raw: string): string | null => {
  const t = raw.trim().toLowerCase();
  return (mode === "test" ? TEST_TXID : c.txid).test(t) ? t : null;
};

/** Rounded up so rounding never leaves an invoice short. */
export const cryptoAmount = (eurCents: number, rate: number, decimals: number) => {
  const f = 10 ** decimals;
  return (Math.ceil((eurCents / 100 / rate) * f - 1e-6) / f).toFixed(decimals);
};

const cache = new Map<string, { rate: number; at: number }>();
export async function eurRate(c: Def): Promise<number> {
  if (paymentMode() === "test") return c.testRate;
  const hit = cache.get(c.id);
  if (hit && Date.now() - hit.at < 30_000) return hit.rate;
  const r = await fetch(`https://api.kraken.com/0/public/Ticker?pair=${c.pair}`, { signal: AbortSignal.timeout(6000), cache: "no-store" });
  const j = (await r.json()) as { result?: Record<string, { c: string[] }> };
  const rate = Number(Object.values(j.result ?? {})[0]?.c?.[0]);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("rate unavailable");
  cache.set(c.id, { rate, at: Date.now() });
  return rate;
}
