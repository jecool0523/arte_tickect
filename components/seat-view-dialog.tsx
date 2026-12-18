"use client"

import SeatViewPanel from "@/components/seat-view-panel"
import MobileSheet from "@/components/ui/mobile-sheet"
import type { SeatViewLayout } from "@/lib/seat-view"

export default function SeatViewDialog({ layout, seatId, onClose }: {
  layout: SeatViewLayout
  seatId: string
  onClose: () => void
}) {
  return (
    <MobileSheet
      open
      onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}
      title="좌석 시야"
      handleOnly
      contentClassName="sm:max-w-3xl"
    >
      <SeatViewPanel key={seatId} layout={layout} seatId={seatId} />
    </MobileSheet>
  )
}
