import { endAdminSession, go, sameOrigin } from "@/lib/http.ts";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  await endAdminSession();
  return go("/admin/login");
}
