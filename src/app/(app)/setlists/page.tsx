import type { Metadata } from "next"
import { SetlistsView } from "@/components/setlists/setlists-view"

export const metadata: Metadata = { title: "Setlists" }

export default function SetlistsPage() {
  return <SetlistsView />
}
