import { SetlistDetail } from "@/components/setlists/setlist-detail";

export const metadata = { title: "Setlist" };

export default function SetlistPage({ params }: { params: { id: string } }) {
  return <SetlistDetail setlistId={params.id} />;
}
