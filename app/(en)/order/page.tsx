import { OrderPage } from "@/components/OrderPage.tsx";
import { meta } from "@/components/pages.tsx";
export const metadata = meta("en", "order");
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  return <OrderPage locale="en" query={await searchParams} />;
}
