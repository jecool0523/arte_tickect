"use client"

import { useState } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { getSeatDisplayLabel } from "@/lib/seat-map"
import { getSeatViewImagePath, resolveSeatView, type SeatViewLayout } from "@/lib/seat-view"

export default function SeatViewPanel({ layout, seatId }: { layout: SeatViewLayout; seatId: string }) {
  const [expanded, setExpanded] = useState(false)
  const [failedSrc, setFailedSrc] = useState<string>()
  const result = resolveSeatView(layout, seatId)
  const src = result.kind !== "missing" ? getSeatViewImagePath(layout, result.photo, expanded ? "full" : "preview") : undefined

  return (
    <section className="space-y-3 text-sm text-foreground" aria-label="좌석 시야 결과">
      <div aria-live="polite">
        <p className="font-semibold">{getSeatDisplayLabel(seatId)}</p>
        <p className="text-muted-foreground">
          {result.kind === "exact" ? "해당 좌석 실사진" : result.kind === "reference" ? "같은 구역 참고 사진" : "등록된 시야 사진 없음"}
        </p>
      </div>
      {result.kind !== "missing" && (
        <>
          {src && src !== failedSrc ? (
            <div className={expanded ? "max-h-[60dvh] overflow-auto rounded-lg" : ""}>
              <Image key={src} src={src} alt={result.photo.alt} width={1280} height={720}
                className={expanded ? "h-auto min-w-[150%] max-w-none rounded-lg bg-muted" : "h-auto w-full rounded-lg bg-muted"}
                onError={() => setFailedSrc(src)} />
            </div>
          ) : <p role="status">시야 사진을 불러오지 못했습니다.</p>}
          {((src && src !== failedSrc) || expanded) && (
            <Button type="button" size="sm" variant="outline" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "기본 크기로 보기" : "사진 확대"}
            </Button>
          )}
          <p>촬영: {getSeatDisplayLabel(result.photo.seatId)} · {result.photo.date}</p>
          <p>무대 세팅: {layout.setup}</p>
          {result.photo.observations.length > 0 && (
            <ul className="list-disc space-y-1 pl-4">
              {result.photo.observations.map((note) => <li key={note}>{note}</li>)}
            </ul>
          )}
        </>
      )}
      <p className="text-xs text-muted-foreground">무대 세트, 촬영 조건, 앞사람에 따라 실제 시야가 달라질 수 있습니다.</p>
    </section>
  )
}
