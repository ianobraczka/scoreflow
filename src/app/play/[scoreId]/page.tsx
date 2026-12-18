import { PlayerLoader } from "@/components/player/player-loader";

export const metadata = { title: "Modo Palco" };

/**
 * /play/[scoreId]?setlistId=...
 * Página enxuta: os dados (fila da setlist) e o PDF são carregados no cliente,
 * o que permite trocar de música instantaneamente e usar o cache offline.
 * A proteção de sessão fica a cargo do middleware.
 */
export default function PlayPage({
  params,
  searchParams,
}: {
  params: { scoreId: string };
  searchParams: { setlistId?: string };
}) {
  return (
    <PlayerLoader
      scoreId={params.scoreId}
      setlistId={searchParams.setlistId ?? null}
    />
  );
}
