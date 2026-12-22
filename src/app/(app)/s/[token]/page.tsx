import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { SharedSetlistView } from "@/components/setlists/shared-setlist-view";
import { getSharedSetlist } from "@/lib/share/shared-setlist";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// o token está na URL: não indexar e não vazar em cabeçalhos Referer
export const metadata: Metadata = {
  title: "Setlist compartilhada — ScoreFlow",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function SharedSetlistPage({
  params,
}: {
  params: { token: string };
}) {
  const shared = await getSharedSetlist(params.token);

  if (!shared) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <h1 className="mb-2 text-xl font-semibold">Link indisponível</h1>
        <p className="mb-6 text-muted-foreground">
          Este link de compartilhamento não existe ou foi desativado por quem o enviou. Peça um
          link novo.
        </p>
        <Button asChild variant="outline">
          <Link href="/">Ir para minhas setlists</Link>
        </Button>
      </div>
    );
  }

  const {
    data: { user },
  } = await createClient().auth.getUser();

  return (
    <SharedSetlistView
      owner={shared.ownerName}
      isOwner={user?.id === shared.ownerId}
      ownSetlistId={shared.setlistId}
      name={shared.name}
      description={shared.description}
      songs={shared.songs}
    />
  );
}
