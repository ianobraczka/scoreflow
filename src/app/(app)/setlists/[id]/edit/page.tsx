import { SetlistForm } from "@/components/setlists/setlist-form";

export const metadata = { title: "Editar Setlist" };

export default function EditSetlistPage({ params }: { params: { id: string } }) {
  return <SetlistForm key={params.id} mode="edit" setlistId={params.id} />;
}
