import { meta, TrackPage } from "@/components/pages.tsx";
export const metadata = meta("en", "track");
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  return <TrackPage locale="en" query={await searchParams} />;
}
