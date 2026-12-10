import { Suspense } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { SetlistDetailView } from "@/components/setlists/setlist-detail-view"

async function SetlistDetail({ params }: { params: PageProps<"/setlists/[id]">["params"] }) {
  const { id } = await params
  return <SetlistDetailView id={id} />
}

export default function SetlistPage({ params }: PageProps<"/setlists/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:px-6 lg:py-10">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
      }
    >
      <SetlistDetail params={params} />
    </Suspense>
  )
}
