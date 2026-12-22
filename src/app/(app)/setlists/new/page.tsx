import { SetlistForm } from "@/components/setlists/setlist-form";

export const metadata = { title: "Nova Setlist" };

/** `/setlists/new` cria; `/setlists/new?from=<id>` duplica a setlist informada. */
export default function NewSetlistPage({
  searchParams,
}: {
  searchParams: { from?: string };
}) {
  const from = searchParams.from;
  return (
    <SetlistForm
      key={from ?? "new"}
      mode={from ? "duplicate" : "new"}
      setlistId={from}
    />
  );
}
