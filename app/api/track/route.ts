import { clientIp, go, sameOrigin } from "@/lib/http.ts";
import { href, isLocale } from "@/lib/i18n.ts";
import { notify } from "@/lib/mail.ts";
import { findOrder } from "@/lib/orders.ts";
import { allow } from "@/lib/security.ts";

/** The answer is the same whether or not the order exists. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const f = await req.formData(), l = isLocale(f.get("locale")) ? (f.get("locale") as "en" | "ro") : "en";
  if (!allow(`track:${clientIp(req)}`, 8, 900)) return go(href(l, "/track") + "?e=rate_limit");
  const o = findOrder(String(f.get("ref") ?? ""), String(f.get("email") ?? ""));
  if (o && allow(`link:${o.id}`, 5, 3600)) void notify(o, "link");
  return go(href(l, "/track") + "?ok=link");
}
