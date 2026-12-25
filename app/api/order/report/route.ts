import { fileResponse } from "@/lib/files.ts";
import { currentOrder } from "@/lib/http.ts";
import { orderDocs } from "@/lib/orders.ts";

export async function GET(req: Request) {
  const o = await currentOrder(), id = new URL(req.url).searchParams.get("id");
  const doc = o?.status === "completed" ? orderDocs(o.id).find((d) => d.id === id && d.kind === "report") : undefined;
  return doc ? fileResponse(doc) : new Response("Not found", { status: 404 });
}
