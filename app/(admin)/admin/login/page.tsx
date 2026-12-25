import { redirect } from "next/navigation";
import { Logo } from "@/components/Shell.tsx";
import { ADMIN_ERRORS } from "@/lib/admin-labels.ts";
import { currentAdmin } from "@/lib/http.ts";

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await currentAdmin()) redirect("/admin");
  const { e } = await searchParams;
  return (
    <>
      <header className="top"><div className="wrap"><Logo /></div></header>
      <main className="page narrow stack">
        <h1>Administrator sign in</h1>
        {e && ADMIN_ERRORS[e] && <p className="flash bad" role="alert">{ADMIN_ERRORS[e]}</p>}
        <form className="panel" action="/api/admin/login" method="post">
          <div className="field"><label htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" autoComplete="username" required /></div>
          <div className="field"><label htmlFor="password">Password</label><input className="input" id="password" name="password" type="password" autoComplete="current-password" required /></div>
          <button className="btn">Sign in</button>
        </form>
      </main>
    </>
  );
}
