import { checkFiles, MAX_BODY } from "@/lib/files.ts";
import { currentAdmin, go, sameOrigin } from "@/lib/http.ts";
import { notify } from "@/lib/mail.ts";
import { addMessage, addReport, advance, AppError, approve, confirmPayment, decline, getOrder, rejectPayment, requestInfo, stepBack } from "@/lib/orders.ts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const admin = await currentAdmin();
  if (!admin) return go("/admin/login");
  const o = getOrder((await params).id);
  if (!o) return new Response("Not found", { status: 404 });
  const back = (q: string) => go(`/admin/orders/${o.id}?${q}`);
  if (!(Number(req.headers.get("content-length")) <= MAX_BODY)) return back("e=files");
  const who = admin.email;
  try {
    const f = await req.formData(), text = (k: string) => String(f.get(k) ?? "").trim(), on = (k: string) => f.get(k) === "yes";
    const note = text("note");
    switch (f.get("action")) {
      case "approve":
        approve(o, { ownership: on("ownership"), evidence: on("evidence"), lawful: on("lawful"), basis: text("basis"), priceCents: Math.round(Number(text("price")) * 100), platforms: f.getAll("platforms").map(String) }, who);
        void notify(o, "approved");
        break;
      case "info": requestInfo(o, note, who); void notify(o, "info_needed", note); break;
      case "decline": decline(o, note, who); void notify(o, "declined", note); break;
      case "confirm_payment": confirmPayment(o, text("invoice"), on("verified"), who); void notify(o, "paid"); break;
      case "reject_payment": rejectPayment(o, text("invoice"), note, who); void notify(o, "payment_rejected", note); break;
      case "advance": advance(o, text("to"), note, who); void notify(o, text("to"), note); break;
      case "back": stepBack(o, note, who); break;
      case "message": addMessage(o, "team", text("body"), who); void notify(o, "message"); break;
      case "report": {
        const files = await checkFiles(f.getAll("report"), true);
        if (!files) return back("e=files");
        addReport(o, files, who);
        break;
      }
      default: return back("e=server");
    }
    return back("ok=1");
  } catch (e) {
    if (e instanceof AppError) return back(`e=${e.code}`);
    console.error("admin action failed", e);
    return back("e=server");
  }
}
