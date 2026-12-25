import Link from "next/link";
import { AdminShell, requireAdmin } from "@/components/AdminShell.tsx";
import { When } from "@/components/bits.tsx";
import { all } from "@/lib/db.ts";
import { euro } from "@/lib/format.ts";

const PER_PAGE = 100;
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  await requireAdmin();
  const page = Math.max(1, Math.floor(Number((await searchParams).p)) || 1);
  const rows = all<{ id: string; email: string; locale: string; orders: number; last: number; paid: number }>(
    `SELECT c.id, c.email, c.locale, COUNT(o.id) orders, COALESCE(MAX(o.updated_at), c.created_at) last,
       COALESCE((SELECT SUM(i.eur_cents) FROM invoices i JOIN orders x ON x.id = i.order_id WHERE x.customer_id = c.id AND i.status = 'confirmed' AND i.mode = 'live'), 0) paid
     FROM customers c LEFT JOIN orders o ON o.customer_id = c.id GROUP BY c.id ORDER BY last DESC LIMIT ? OFFSET ?`, PER_PAGE + 1, (page - 1) * PER_PAGE);
  return (
    <AdminShell>
      <h1>Customers</h1>
      {rows.length === 0 ? <p className="panel">Customers appear here after their first request.</p> : (
        <div className="tbl"><table>
          <thead><tr><th>Email</th><th>Language</th><th>Orders</th><th>Paid (test payments excluded)</th><th>Last activity</th></tr></thead>
          <tbody>{rows.slice(0, PER_PAGE).map((c) => (
            <tr key={c.id}><td><Link href={`/admin?q=${encodeURIComponent(c.email)}`}>{c.email}</Link></td><td>{c.locale === "ro" ? "Romanian" : "English"}</td><td>{c.orders}</td><td>{euro(c.paid, "en")}</td><td><When at={c.last} locale="en" /></td></tr>
          ))}</tbody>
        </table></div>
      )}
      <p style={{ display: "flex", gap: 16 }}>{page > 1 && <Link href={`/admin/customers?p=${page - 1}`}>Previous</Link>}{rows.length > PER_PAGE && <Link href={`/admin/customers?p=${page + 1}`}>Next</Link>}</p>
    </AdminShell>
  );
}
