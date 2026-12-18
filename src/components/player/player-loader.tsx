"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";
import type { PlayerProps } from "./player";

// pdf.js depende de APIs do browser (DOMMatrix, Worker): nunca renderizar no servidor.
const Player = dynamic(() => import("./player").then((m) => m.Player), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 flex items-center justify-center bg-background text-muted-foreground">
      <Loader2 className="h-8 w-8 animate-spin" />
    </div>
  ),
});

export function PlayerLoader(props: PlayerProps) {
  return <Player {...props} />;
}
