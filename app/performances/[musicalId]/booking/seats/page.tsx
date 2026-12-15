import type { Metadata } from "next"
import { notFound } from "next/navigation"
import SeatSelectionRoutePage from "@/components/seat-selection-route-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getLiveMusical } from "@/lib/server/performances"
import { getSeatView } from "@/lib/seat-view"
import { requireAuthUser } from "@/lib/server/require-auth"

export const metadata: Metadata = {
  title: "좌석 선택",
  robots: { index: false, follow: false },
}

export default async function SeatSelectionPage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  if (!isKnownMusicalId(musicalId)) notFound()
  const musical = await getLiveMusical(musicalId)
  if (!musical) notFound()
  await requireAuthUser(`/performances/${musicalId}/booking/seats`)
  return <SeatSelectionRoutePage musical={musical} seatViewLayout={getSeatView(musical.id, musical.venue)} />
}