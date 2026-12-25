import crypto from "node:crypto";
import { cookies } from "next/headers";
import { secureCookies } from "./config.ts";
import { one, run } from "./db.ts";
import { getOrder, type Order } from "./orders.ts";
import { orderIdFromToken, sha256 } from "./security.ts";

export const ORDER_COOKIE = "cvc_order";
const ADMIN_COOKIE = "cvc_admin";
const ADMIN_HOURS = 12;

/** Relative on purpose, so it is right behind any proxy or domain. */
export const go = (location: string) => new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });

export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try { return !!origin && new URL(origin).host === host; } catch { return false; }
}
export function clientIp(req: Request) {
  const h = process.env.CLIENT_IP_HEADER;
  return (h ? req.headers.get(h) : req.headers.get("x-forwarded-for")?.split(",").pop())?.trim() || "unknown";
}

export async function setOrderCookie(token: string) {
  (await cookies()).set(ORDER_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 60 * 86400 });
}
export async function currentOrder(): Promise<Order | null> {
  const id = orderIdFromToken((await cookies()).get(ORDER_COOKIE)?.value);
  return (id && getOrder(id)) || null;
}

export type Admin = { id: string; email: string };
export async function startAdminSession(adminId: string) {
  const token = crypto.randomBytes(32).toString("base64url"), maxAge = ADMIN_HOURS * 3600;
  run("DELETE FROM admin_sessions WHERE expires_at < ?", Date.now());
  run("INSERT INTO admin_sessions VALUES (?,?,?)", sha256(token), adminId, Date.now() + maxAge * 1000);
  (await cookies()).set(ADMIN_COOKIE, token, { httpOnly: true, sameSite: "strict", secure: secureCookies(), path: "/", maxAge });
}
export async function currentAdmin(): Promise<Admin | null> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!token) return null;
  return one<Admin>("SELECT a.id, a.email FROM admin_sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ? AND s.expires_at > ?", sha256(token), Date.now()) ?? null;
}
export async function endAdminSession() {
  const c = await cookies(), token = c.get(ADMIN_COOKIE)?.value;
  if (token) run("DELETE FROM admin_sessions WHERE token_hash = ?", sha256(token));
  c.delete(ADMIN_COOKIE);
}
