import { Suspense } from "react"
import { notFound } from "next/navigation"
import type { QueueEntry } from "@/components/viewer/score-viewer"
import { ScoreViewerLoader } from "@/components/viewer/score-viewer-loader"
import { createClient } from "@/lib/supabase/server"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Props = PageProps<"/play/[scoreId]">

async function Player({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { scoreId } = await params
  const { setlist: setlistParam } = await searchParams
  if (!UUID_RE.test(scoreId)) notFound()

  const supabase = await createClient()
  const { data: score } = await supabase.from("scores").select("*").eq("id", scoreId).maybeSingle()
  if (!score) notFound()

  let setlist: { id: string; name: string; queue: QueueEntry[] } | null = null

  if (typeof setlistParam === "string" && UUID_RE.test(setlistParam)) {
    const { data } = await supabase
      .from("setlists")
      .select("id, name, items:setlist_items(position, score:scores(id, title, composer, google_file_id))")
      .eq("id", setlistParam)
      .maybeSingle()

    if (data) {
      const queue = [...data.items]
        .sort((a, b) => a.position - b.position)
        .flatMap((item) => (item.score ? [item.score] : []))
      if (queue.some((entry) => entry.id === score.id)) {
        setlist = { id: data.id, name: data.name, queue }
      }
    }
  }

  return <ScoreViewerLoader key={score.id} score={score} setlist={setlist} />
}

export default function PlayPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-neutral-950" />}>
      <Player params={params} searchParams={searchParams} />
    </Suspense>
  )
}
