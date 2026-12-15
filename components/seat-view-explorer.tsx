"use client"

import { useState } from "react"
import SeatViewPanel from "@/components/seat-view-panel"
import { FLOOR_1, type SeatFloor } from "@/lib/musical-config"
import { FLOOR_OPTIONS, SEAT_AREAS, getSeatRows, getSeatSectionsByFloor, type SeatArea, type SeatCell } from "@/lib/seat-map"
import type { SeatViewLayout } from "@/lib/seat-view"

const selectClass = "w-full rounded-md border border-border bg-background px-2 py-2 text-sm"

export default function SeatViewExplorer({ layout }: { layout: SeatViewLayout }) {
  const [floor, setFloor] = useState<SeatFloor>(FLOOR_1)
  const [blockId, setBlockId] = useState("")
  const [area, setArea] = useState<SeatArea>("C")
  const [rowNumber, setRowNumber] = useState(1)
  const [selectedSeat, setSelectedSeat] = useState<SeatCell | null>(null)
  const sections = getSeatSectionsByFloor(floor)
  const block = sections.find((section) => section.id === blockId) ?? sections[0]
  const rows = getSeatRows(block)
  const row = rows.find((entry) => entry.row === rowNumber) ?? rows[0]
  const seats = row.areas.find((entry) => entry.area.id === area)?.seats ?? []

  function chooseSeat(seat: SeatCell, sectionId: string) {
    setBlockId(sectionId)
    setArea(seat.area)
    setRowNumber(seat.row)
    setSelectedSeat(seat)
  }

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
      <section className="min-w-0 space-y-4 rounded-xl border border-border p-4" aria-label="좌석도와 좌석 검색">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <label htmlFor="seat-view-floor" className="text-sm">층
            <select id="seat-view-floor" className={selectClass} value={floor} onChange={(event) => {
              setFloor(event.target.value as SeatFloor)
              setBlockId("")
              setRowNumber(1)
              setSelectedSeat(null)
            }}>
              {FLOOR_OPTIONS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-sm">블록
            <select className={selectClass} value={block.id} onChange={(event) => {
              setBlockId(event.target.value)
              setRowNumber(1)
              setSelectedSeat(null)
            }}>
              {sections.map((section) => <option key={section.id} value={section.id}>{section.title}</option>)}
            </select>
          </label>
          <label className="text-sm">구역
            <select className={selectClass} value={area} onChange={(event) => {
              setArea(event.target.value as SeatArea)
              setSelectedSeat(null)
            }}>
              {SEAT_AREAS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <label className="text-sm">열
            <select className={selectClass} value={row.row} onChange={(event) => {
              setRowNumber(Number(event.target.value))
              setSelectedSeat(null)
            }}>
              {rows.map((item) => <option key={item.row} value={item.row}>{item.row}열</option>)}
            </select>
          </label>
          <label className="text-sm">좌석
            <select className={selectClass} value={selectedSeat?.id ?? ""} onChange={(event) => {
              const seat = seats.find((item) => item.id === event.target.value)
              setSelectedSeat(seat ?? null)
            }}>
              <option value="">선택</option>
              {seats.map((seat) => <option key={seat.id} value={seat.id}>{seat.seatNumber}번</option>)}
            </select>
          </label>
        </div>
        <p className="text-xs text-muted-foreground">좌석도는 위치 확인용입니다. 좌우로 스크롤하거나 위 목록에서 자리를 선택하세요.</p>
        <p className="rounded-lg bg-purple-100 px-3 py-2 text-center text-sm font-bold text-purple-900">무대</p>
        <div className="max-h-[42dvh] overflow-auto rounded-lg border border-border p-2">
          {sections.map((section) => (
            <div key={section.id} className="mb-3 w-max last:mb-0">
              <h2 className="mb-1 text-sm font-semibold">{section.title}</h2>
              {getSeatRows(section).map(({ row, areas }) => (
                <div key={row} className="mb-1 flex items-center gap-2">
                  <span className="w-8 text-xs text-muted-foreground">{row}열</span>
                  {areas.map(({ area, seats }) => (
                    <div key={area.id} className="flex gap-1">
                      {seats.map((seat) => (
                        <button key={seat.id} type="button" tabIndex={-1} aria-label={seat.label} title={seat.label}
                          aria-pressed={selectedSeat?.id === seat.id} onClick={() => chooseSeat(seat, section.id)}
                          className="h-8 w-8 rounded border border-border text-xs hover:bg-muted aria-pressed:border-purple-700 aria-pressed:bg-purple-700 aria-pressed:text-white">
                          {seat.seatNumber}
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>
      <div className="min-w-0 rounded-xl border border-border p-4">
        {selectedSeat ? <SeatViewPanel key={selectedSeat.id} layout={layout} seatId={selectedSeat.id} />
          : <p className="text-sm text-muted-foreground">시야를 확인할 좌석을 선택하세요.</p>}
      </div>
    </div>
  )
}
