import { checkFiles, MAX_BODY } from "@/lib/files.ts";
import { clientIp, sameOrigin, setOrderCookie } from "@/lib/http.ts";
import { href, isLocale } from "@/lib/i18n.ts";
import { notify, notifyTeam } from "@/lib/mail.ts";
import { AppError, createOrder } from "@/lib/orders.ts";
import { allow, orderToken } from "@/lib/security.ts";

const fail = (error: string, status = 400) => Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail("server", 403);
  const length = Number(req.headers.get("content-length"));
  if (!length) return fail("server", 411);
  if (length > MAX_BODY) return fail("files", 413);
  if (!allow(`request:${clientIp(req)}`, 8, 3600)) return fail("rate_limit", 429);
  try {
    const f = await req.formData();
    const text = (k: string) => String(f.get(k) ?? "").trim();
    if (text("website")) return fail("server"); // honeypot
    const locale = isLocale(f.get("locale")) ? (f.get("locale") as "en" | "ro") : "en";
    const [evidence, ownership] = await Promise.all([checkFiles(f.getAll("evidence")), checkFiles(f.getAll("ownership"))]);
    if (!evidence || !ownership) return fail("files");
    const order = createOrder(
      { vin: text("vin").toUpperCase(), description: text("description"), platforms: f.getAll("platforms").map(String), email: text("email"), attested: f.get("attested") === "yes", locale },
      evidence, ownership,
    );
    await setOrderCookie(orderToken(order.id));
    void notify(order, "received");
    void notifyTeam(order, "New request");
    return Response.json({ next: href(locale, "/order") });
  } catch (e) {
    if (e instanceof AppError) return fail(e.code);
    console.error("request failed", e);
    return fail("server", 500);
  }
}
