import Link from "next/link";
import { AdminShell, requireAdmin } from "@/components/AdminShell.tsx";
import { When } from "@/components/bits.tsx";
import { STATUS, TEAM_TURN } from "@/lib/admin-labels.ts";
import { all } from "@/lib/db.ts";
import type { Order, Status } from "@/lib/orders.ts";

const PER_PAGE = 50;
export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; p?: string }> }) {
  await requireAdmin();
  const { s, q = "", p } = await searchParams, page = Math.max(1, Math.floor(Number(p)) || 1);
  const counts = new Map(all<{ status: Status; n: number }>("SELECT status, COUNT(*) n FROM orders GROUP BY status").map((r) => [r.status, r.n]));
  const sum = (l: Status[]) => l.reduce((a, k) => a + (counts.get(k) ?? 0), 0), every = Object.keys(STATUS) as Status[];
  const tab = q ? "" : s === "all" || (s && s in STATUS) ? s : "todo";
  const list = tab === "todo" ? TEAM_TURN : tab in STATUS ? [tab as Status] : every;
  const like = `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;
  const rows = all<Order & { n: number }>(
    `SELECT o.*, c.email, (SELECT COUNT(*) FROM order_platforms p WHERE p.order_id = o.id AND p.included = 1) n FROM orders o JOIN customers c ON c.id = o.customer_id
     WHERE o.status IN (${list.map(() => "?").join(",")}) AND (o.ref LIKE ? ESCAPE '\\' OR o.vin LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\') ORDER BY o.updated_at DESC LIMIT ? OFFSET ?`,
    ...list, like, like, like, PER_PAGE + 1, (page - 1) * PER_PAGE,
  );
  const link = (n: number) => `/admin?${new URLSearchParams({ ...(q ? { q } : { s: tab }), p: String(n) })}`;
  return (
    <AdminShell>
      <h1>Orders</h1>
      <nav className="tabs" aria-label="Filter">
        <Link href="/admin" aria-current={tab === "todo" ? "page" : undefined}>Needs action {sum(TEAM_TURN)}</Link>
        {every.map((k) => <Link key={k} href={`/admin?s=${k}`} aria-current={tab === k ? "page" : undefined}>{STATUS[k]} {counts.get(k) ?? 0}</Link>)}
        <Link href="/admin?s=all" aria-current={tab === "all" ? "page" : undefined}>All {sum(every)}</Link>
      </nav>
      <form className="search"><label className="vh" htmlFor="q">Search</label><input className="input" id="q" name="q" type="search" defaultValue={q} placeholder="Order number, VIN or email" /><button className="btn">Search</button></form>
      {rows.length === 0 ? <p className="panel">{q ? "No order matches this search." : tab === "todo" ? "Nothing needs your action right now." : "No orders here yet."}</p> : (
        <div className="tbl"><table>
          <thead><tr><th>Order</th><th>Status</th><th>Customer</th><th>VIN</th><th>Platforms</th><th>Updated</th></tr></thead>
          <tbody>{rows.slice(0, PER_PAGE).map((o) => (
            <tr key={o.id}><td><Link className="mono" href={`/admin/orders/${o.id}`}>{o.ref}</Link></td><td><span className={`st${TEAM_TURN.includes(o.status) ? " act" : ""}`}>{STATUS[o.status]}</span></td><td>{o.email}</td><td className="mono small-text">{o.vin}</td><td>{o.n}</td><td><When at={o.updated_at} locale="en" /></td></tr>
          ))}</tbody>
        </table></div>
      )}
      <p style={{ display: "flex", gap: 16 }}>{page > 1 && <Link href={link(page - 1)}>Previous</Link>}{rows.length > PER_PAGE && <Link href={link(page + 1)}>Next</Link>}</p>
    </AdminShell>
  );
}
