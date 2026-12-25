import { OrderPage } from "@/components/OrderPage.tsx";
import { meta } from "@/components/pages.tsx";
export const metadata = meta("ro", "order");
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  return <OrderPage locale="ro" query={await searchParams} />;
}
