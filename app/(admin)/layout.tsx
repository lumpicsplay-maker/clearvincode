import type { Metadata } from "next";
import "@/app/globals.css";
import "@/app/admin.css";

export const metadata: Metadata = { title: "Admin | ClearVINCode", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className="adm">{children}</body></html>;
}
