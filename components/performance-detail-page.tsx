"use client"

import { useRouter } from "next/navigation"
import MusicalDetail from "@/components/musical-detail"
import type { MusicalInfo } from "@/types/musical"
import type { PublicReviewRow } from "@/types/supabase"

export default function PerformanceDetailPage({
  musical,
  hasSeatView,
  initialReviews,
}: {
  musical: MusicalInfo
  hasSeatView?: boolean
  initialReviews?: PublicReviewRow[]
}) {
  const router = useRouter()

  return (
    <MusicalDetail
      musicalInfo={musical}
      seatViewHref={hasSeatView ? `/performances/${musical.id}/seat-view` : undefined}
      initialReviews={initialReviews}
      onNavigateBack={() => router.push("/performances")}
      onNavigateToBooking={() => router.push(`/performances/${musical.id}/booking`)}
    />
  )
}
