import type { Metadata } from "next"
import { notFound } from "next/navigation"
import BookingCompleteRoutePage from "@/components/booking-complete-route-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getLiveMusical } from "@/lib/server/performances"
import { requireAuthUser } from "@/lib/server/require-auth"

export const metadata: Metadata = {
  title: "예매 완료",
  robots: { index: false, follow: false },
}

export default async function BookingCompletePage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  if (!isKnownMusicalId(musicalId)) notFound()
  const [, musical] = await Promise.all([
    requireAuthUser(`/performances/${musicalId}/booking/complete`),
    getLiveMusical(musicalId),
  ])
  if (!musical) notFound()
  return <BookingCompleteRoutePage musical={musical} />
}
