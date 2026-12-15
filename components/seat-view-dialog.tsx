"use client"

import { useEffect, useRef } from "react"
import SeatViewPanel from "@/components/seat-view-panel"
import { Button } from "@/components/ui/button"
import type { SeatViewLayout } from "@/lib/seat-view"

export default function SeatViewDialog({ layout, seatId, onClose }: {
  layout: SeatViewLayout
  seatId: string
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog ref={dialogRef} onClose={onClose} aria-labelledby="seat-view-dialog-title"
      className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-3xl overflow-auto rounded-xl border border-border bg-background p-4 text-foreground shadow-xl backdrop:bg-black/60">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="seat-view-dialog-title" className="text-lg font-bold">좌석 시야</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => dialogRef.current?.close()}>닫기</Button>
      </div>
      <SeatViewPanel key={seatId} layout={layout} seatId={seatId} />
    </dialog>
  )
}
