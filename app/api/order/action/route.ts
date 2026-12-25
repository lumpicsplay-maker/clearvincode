import { cookies } from "next/headers";
import { checkFiles, MAX_BODY } from "@/lib/files.ts";
import { currentOrder, go, ORDER_COOKIE, sameOrigin } from "@/lib/http.ts";
import { href } from "@/lib/i18n.ts";
import { notifyTeam } from "@/lib/mail.ts";
import { addDocuments, addMessage, AppError, createInvoice, submitTxid } from "@/lib/orders.ts";
import { allow } from "@/lib/security.ts";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const o = await currentOrder();
  if (!o) return go("/track?e=link");
  const back = (q: string) => go(`${href(o.locale, "/order")}?${q}`);
  const length = Number(req.headers.get("content-length"));
  if (!length || length > MAX_BODY) return back("e=files");
  if (!allow(`order:${o.id}`, 60, 3600)) return back("e=rate_limit");
  try {
    const f = await req.formData(), text = (k: string) => String(f.get(k) ?? "");
    switch (f.get("action")) {
      case "documents": {
        const [evidence, ownership] = await Promise.all([checkFiles(f.getAll("evidence")), checkFiles(f.getAll("ownership"))]);
        if (!evidence || !ownership) return back("e=files");
        addDocuments(o, evidence, ownership);
        void notifyTeam(o, "Documents added");
        return back("ok=documents");
      }
      case "message":
        addMessage(o, "customer", text("body"));
        void notifyTeam(o, "New customer message");
        return back("ok=message");
      case "invoice":
        await createInvoice(o, text("currency"));
        return go(`${href(o.locale, "/order")}#pay`);
      case "txid":
        submitTxid(o, text("invoice"), text("txid"));
        void notifyTeam(o, "Payment to verify");
        return back("ok=txid");
      case "leave":
        (await cookies()).delete(ORDER_COOKIE);
        return go(href(o.locale));
    }
    return back("e=server");
  } catch (e) {
    if (e instanceof AppError) return back(`e=${e.code}`);
    console.error("order action failed", e);
    return back("e=server");
  }
}
