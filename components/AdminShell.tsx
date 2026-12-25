import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/Shell.tsx";
import { paymentMode } from "@/lib/config.ts";
import { currentAdmin } from "@/lib/http.ts";
import { mailConfigured } from "@/lib/mail.ts";

/** Every admin page renders through this, so none can be reached signed out. */
export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="top"><div className="wrap">
        <Link href="/admin" style={{ color: "inherit", textDecoration: "none" }}><Logo /></Link>
        <nav><Link href="/admin">Orders</Link><Link href="/admin/customers">Customers</Link><form action="/api/admin/logout" method="post"><button>Sign out</button></form></nav>
      </div></header>
      {(paymentMode() === "test" || !mailConfigured()) && (
        <p className="testbar">{[paymentMode() === "test" && "Test payments: no real funds are accepted.", !mailConfigured() && "Email is not configured: customers are not being notified."].filter(Boolean).join(" ")}</p>
      )}
      <main className="page wrap stack">{children}</main>
    </>
  );
}
