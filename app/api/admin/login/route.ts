import { one } from "@/lib/db.ts";
import { clientIp, go, sameOrigin, startAdminSession } from "@/lib/http.ts";
import { allow, checkPassword, hashPassword } from "@/lib/security.ts";

let dummy = "";
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response("Forbidden", { status: 403 });
  const f = await req.formData(), email = String(f.get("email") ?? "").trim().toLowerCase();
  if (!allow(`login:${clientIp(req)}`, 10, 900) || !allow(`login:${email}`, 20, 900)) return go("/admin/login?e=rate_limit");
  const a = one<{ id: string; password: string }>("SELECT id, password FROM admins WHERE email = ?", email);
  // Same work for unknown emails, so timing does not reveal which exist.
  const ok = checkPassword(String(f.get("password") ?? ""), a?.password ?? (dummy ||= hashPassword("unused")));
  if (!a || !ok) return go("/admin/login?e=login");
  await startAdminSession(a.id);
  return go("/admin");
}
