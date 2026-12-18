import type { Metadata } from "next"
import { notFound } from "next/navigation"
import BookingRoutePage from "@/components/booking-route-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getBookingAccess } from "@/lib/server/booking-access"
import { getLiveMusical } from "@/lib/server/performances"
import { requireAuthUser } from "@/lib/server/require-auth"
import { getTurnstileSiteKey, isTurnstileEnabled } from "@/lib/server/turnstile"
import type { BookingAccess } from "@/lib/booking-access"

export const metadata: Metadata = {
  title: "예매 정보 입력",
  robots: { index: false, follow: false },
}

export default async function BookingPage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  if (!isKnownMusicalId(musicalId)) notFound()
  // Auth/profile and the public show info are independent; load them together.
  const [auth, musical] = await Promise.all([
    requireAuthUser(`/performances/${musicalId}/booking`),
    getLiveMusical(musicalId),
  ])
  if (!musical) notFound()
  const turnstileSiteKey = isTurnstileEnabled() ? getTurnstileSiteKey() : ""
  // Preflight on the server so the form/closed state renders on first paint;
  // the client still re-checks through /api/booking-period when this is absent.
  let initialAccess: BookingAccess | undefined
  try { initialAccess = await getBookingAccess(musicalId, auth.user.id, auth.profile?.is_presale_user) } catch { initialAccess = undefined }
  return <BookingRoutePage musical={musical} turnstileSiteKey={turnstileSiteKey} initialAccess={initialAccess} />
}
