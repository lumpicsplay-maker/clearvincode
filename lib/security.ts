import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./config.ts";
import { one, run } from "./db.ts";

let cached: string | undefined;
function secret(): string {
  if (cached) return cached;
  if (process.env.APP_SECRET) {
    if (process.env.APP_SECRET.length < 32) throw new Error("APP_SECRET must be at least 32 characters");
    return (cached = process.env.APP_SECRET);
  }
  const file = path.join(dataDir(), "secret");
  fs.mkdirSync(dataDir(), { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(file, crypto.randomBytes(48).toString("base64url"), { flag: "wx", mode: 0o600 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
  }
  return (cached = fs.readFileSync(file, "utf8"));
}

export const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

/** Private order link: derived, never stored, unguessable without the secret. */
export const orderToken = (orderId: string) =>
  `${orderId}.${crypto.createHmac("sha256", secret()).update(`order:${orderId}`).digest("base64url")}`;

export function orderIdFromToken(token: string | undefined | null): string | null {
  const id = token?.split(".")[0];
  if (!token || !id) return null;
  const a = Buffer.from(token), b = Buffer.from(orderToken(id));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}

const scrypt = (pw: string, salt: Buffer) => crypto.scryptSync(pw, salt, 64, { N: 65536, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString("base64")}:${scrypt(pw, salt).toString("base64")}`;
}
export function checkPassword(pw: string, stored: string) {
  const [s, h] = stored.split(":");
  return crypto.timingSafeEqual(scrypt(pw, Buffer.from(s, "base64")), Buffer.from(h, "base64"));
}

/** Returns false once `max` hits were made within the window. */
export function allow(key: string, max: number, windowSec: number): boolean {
  const now = Date.now(), k = sha256(key);
  run("DELETE FROM rate_limits WHERE reset_at < ?", now);
  run("INSERT INTO rate_limits VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = count + 1", k, now + windowSec * 1000);
  return one<{ count: number }>("SELECT count FROM rate_limits WHERE key = ?", k)!.count <= max;
}
