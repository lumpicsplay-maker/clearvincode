import type { Viewport } from "next";
import { Shell } from "@/components/Shell.tsx";

export const viewport: Viewport = { themeColor: "#0a1233" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <Shell locale="ro">{children}</Shell>;
}
