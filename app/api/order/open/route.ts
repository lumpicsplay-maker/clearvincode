import { go, setOrderCookie } from "@/lib/http.ts";
import { href } from "@/lib/i18n.ts";
import { getOrder } from "@/lib/orders.ts";
import { orderIdFromToken } from "@/lib/security.ts";

/** Swaps the emailed token for a cookie, so the token never stays in the address bar. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get("t"), id = orderIdFromToken(token);
  const order = id ? getOrder(id) : undefined;
  if (!order) return go("/track?e=link");
  await setOrderCookie(token!);
  return go(href(order.locale, "/order"));
}
