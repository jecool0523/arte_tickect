import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import SeatSelectionRoutePage from "@/components/seat-selection-route-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getBookingAccess } from "@/lib/server/booking-access"
import { getLiveMusical } from "@/lib/server/performances"
import { getSeatView } from "@/lib/seat-view"
import { requireAuthUser } from "@/lib/server/require-auth"
import { getSeatInventory, type SeatInventory } from "@/lib/server/seat-inventory"

export const metadata: Metadata = {
  title: "좌석 선택",
  robots: { index: false, follow: false },
}

export default async function SeatSelectionPage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  if (!isKnownMusicalId(musicalId)) notFound()
  const [auth, musical] = await Promise.all([
    requireAuthUser(`/performances/${musicalId}/booking/seats`),
    getLiveMusical(musicalId),
  ])
  if (!musical) notFound()
  // Server-side gate: never rely on the client's sessionStorage access flag.
  // Read the booking window and the seat inventory together so the first paint
  // already has both instead of waiting for two client fetches.
  const [accessResult, inventoryResult] = await Promise.allSettled([
    getBookingAccess(musicalId, auth.user.id, auth.profile?.is_presale_user),
    getSeatInventory(musicalId),
  ])
  if (accessResult.status === "rejected") redirect(`/performances/${musicalId}/booking`)
  const access = accessResult.value
  if (!access.isOpen) redirect(`/performances/${musicalId}/booking`)
  const initialInventory: SeatInventory | undefined = inventoryResult.status === "fulfilled" ? inventoryResult.value : undefined
  return <SeatSelectionRoutePage musical={musical} seatViewLayout={getSeatView(musical.id, musical.venue)} initialAccess={access} initialInventory={initialInventory} />
}
