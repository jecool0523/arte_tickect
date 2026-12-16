import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import SeatSelectionRoutePage from "@/components/seat-selection-route-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getBookingAccess } from "@/lib/server/booking-access"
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
  const { user } = await requireAuthUser(`/performances/${musicalId}/booking/seats`)
  // Server-side gate: never rely on the client's sessionStorage access flag.
  let access: Awaited<ReturnType<typeof getBookingAccess>>
  try { access = await getBookingAccess(musicalId, user.id) }
  catch { redirect(`/performances/${musicalId}/booking`) }
  if (!access.isOpen) redirect(`/performances/${musicalId}/booking`)
  return <SeatSelectionRoutePage musical={musical} seatViewLayout={getSeatView(musical.id, musical.venue)} />
}