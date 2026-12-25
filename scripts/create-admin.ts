// Usage: ADMIN_PASSWORD='…' npm run admin:create -- you@example.com
// Creates the administrator, or resets the password if the email already exists.
import crypto from "node:crypto";
import { one, run } from "../lib/db.ts";
import { hashPassword } from "../lib/security.ts";

const email = process.argv[2]?.trim().toLowerCase(), pw = process.env.ADMIN_PASSWORD ?? "";
if (!email?.includes("@") || pw.length < 12) {
  console.error("Give an email argument and an ADMIN_PASSWORD of at least 12 characters.");
  process.exit(1);
}
run("INSERT INTO admins VALUES (?,?,?,?) ON CONFLICT(email) DO UPDATE SET password = excluded.password", crypto.randomUUID(), email, hashPassword(pw), Date.now());
run("DELETE FROM admin_sessions WHERE admin_id = ?", one<{ id: string }>("SELECT id FROM admins WHERE email = ?", email)!.id);
console.log(`Administrator ready: ${email}`);
