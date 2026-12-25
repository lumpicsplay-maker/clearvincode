import { one } from "@/lib/db.ts";
import { fileResponse } from "@/lib/files.ts";
import { currentAdmin } from "@/lib/http.ts";
import { log, type Doc } from "@/lib/orders.ts";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await currentAdmin();
  if (!admin) return new Response("Not found", { status: 404 });
  const doc = one<Doc>("SELECT * FROM documents WHERE id = ?", (await params).id);
  if (!doc) return new Response("Not found", { status: 404 });
  log(doc.order_id, admin.email, "document_opened", doc.name);
  return fileResponse(doc);
}
