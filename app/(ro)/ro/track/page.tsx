import { meta, TrackPage } from "@/components/pages.tsx";
export const metadata = meta("ro", "track");
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; ok?: string }> }) {
  return <TrackPage locale="ro" query={await searchParams} />;
}
