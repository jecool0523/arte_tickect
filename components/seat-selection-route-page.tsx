"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import SeatSelectionWindow from "@/components/seat-selection-window"
import { summarizeSeatGrades } from "@/lib/seat-map"
import { useBookingDrafts } from "@/components/booking-draft-provider"
import { clearNavigationFeedback } from "@/lib/navigation-feedback"
import { useToast } from "@/hooks/use-toast"
import { createEmptyUnavailableSeats, type SeatStatistics, type UnavailableSeats } from "@/lib/musical-config"
import type { BookingAccess } from "@/lib/booking-access"
import type { SeatViewLayout } from "@/lib/seat-view"
import type { MusicalInfo } from "@/types/musical"
import { MAX_BOOKING_SEATS } from "@/lib/security/validation"

type SeatInventorySnapshot = {
  unavailableSeats: UnavailableSeats
  statistics: SeatStatistics
}

const emptyStatistics: SeatStatistics = { total_bookings: 0, total_seats_booked: 0, unique_students: 0 }

function maxSeatsFor(access?: BookingAccess) {
  if (!access) return 0
  return access.presale && typeof access.presaleRemaining === "number"
    ? Math.min(MAX_BOOKING_SEATS, access.presaleRemaining) : MAX_BOOKING_SEATS
}

export default function SeatSelectionRoutePage({
  musical,
  seatViewLayout,
  initialAccess,
  initialInventory,
}: {
  musical: MusicalInfo
  seatViewLayout?: SeatViewLayout
  initialAccess?: BookingAccess
  initialInventory?: SeatInventorySnapshot
}) {
  const router = useRouter()
  const { toast } = useToast()
  const { hydrated, getDraft, updateDraft } = useBookingDrafts()
  const draft = getDraft(musical.id)
  const guardShownRef = useRef(false)
  const [maxSelectableSeats, setMaxSelectableSeats] = useState(() => maxSeatsFor(initialAccess))

  useEffect(() => {
    if (!hydrated || !draft.accessGranted) return
    // The server already resolved the booking window (and quota) for this render.
    if (initialAccess) {
      if (!initialAccess.isOpen) { router.replace(`/performances/${musical.id}/booking`); return }
      setMaxSelectableSeats(maxSeatsFor(initialAccess))
      return
    }
    let cancelled = false
    setMaxSelectableSeats(0)
    void (async () => {
      try {
        const response = await fetch(`/api/booking-period/${musical.id}`, { cache: "no-store" })
        const data = await response.json()
        if (cancelled) return
        if (!response.ok || !data.success) throw new Error("quota unavailable")
        if (!data.isOpen) { router.replace(`/performances/${musical.id}/booking`); return }
        setMaxSelectableSeats(data.presale && typeof data.presaleRemaining === "number"
          ? Math.min(MAX_BOOKING_SEATS, data.presaleRemaining) : MAX_BOOKING_SEATS)
      } catch {
        if (!cancelled) {
          toast({ title: "선택 한도 확인 실패", description: "예매 화면에서 다시 시도해주세요.", variant: "destructive" })
          router.replace(`/performances/${musical.id}/booking`)
        }
      }
    })()
    return () => { cancelled = true }
  }, [draft.accessGranted, hydrated, initialAccess, musical.id, router, toast])
  const [unavailableSeats, setUnavailableSeats] = useState<UnavailableSeats>(() => initialInventory?.unavailableSeats ?? createEmptyUnavailableSeats())
  const [connectionStatus, setConnectionStatus] = useState<"connected" | "loading" | "error">(initialInventory ? "connected" : "loading")
  const [statistics, setStatistics] = useState<SeatStatistics>(() => initialInventory?.statistics ?? emptyStatistics)

  useEffect(() => {
    if (!hydrated || draft.accessGranted) return
    if (!guardShownRef.current) {
      guardShownRef.current = true
      toast({ title: "예매 단계 확인", description: "예매 가능 여부를 먼저 확인해주세요." })
    }
    router.replace(`/performances/${musical.id}/booking`)
  }, [draft.accessGranted, hydrated, musical.id, router, toast])

  useEffect(() => {
    if (!hydrated || !draft.accessGranted) return
    let cancelled = false

    const loadSeatStatus = async () => {
      try {
        const response = await fetch(`/api/seats/${musical.id}?t=${Date.now()}`, { cache: "no-store" })
        if (!response.ok) throw new Error("seat status unavailable")
        const data = await response.json()
        if (cancelled) return
        if (!data.success || data.needsSetup) throw new Error("seat status unavailable")
        setUnavailableSeats(data.unavailableSeats || createEmptyUnavailableSeats())
        setStatistics(data.statistics || emptyStatistics)
        setConnectionStatus("connected")
      } catch {
        if (!cancelled) {
          setConnectionStatus("error")
        }
      }
    }

    // The server prefetched the current inventory; only poll for changes.
    if (!initialInventory) void loadSeatStatus()
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") void loadSeatStatus() }
    const interval = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void loadSeatStatus()
    }, 5000)
    document.addEventListener("visibilitychange", refreshWhenVisible)
    return () => {
      cancelled = true
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refreshWhenVisible)
    }
  }, [draft.accessGranted, hydrated, initialInventory, musical.id])

  if (!hydrated || !draft.accessGranted) {
    return <div className="flex min-h-[100dvh] items-center justify-center text-sm text-gray-500">예매 단계를 확인하고 있습니다.</div>
  }

  const handleSeatClick = (seatId: string, seatGrade: string) => {
    if (draft.selectedSeats.length >= maxSelectableSeats && !draft.selectedSeats.includes(seatId)) {
      toast({
        title: "선택 제한",
        description: maxSelectableSeats === 0 ? "선택 가능한 수량을 확인 중입니다." : `현재 최대 ${maxSelectableSeats}석까지 예매할 수 있습니다.`,
        variant: "destructive",
      })
      return
    }

    updateDraft(musical.id, (current) => {
      const removedIndex = current.selectedSeats.indexOf(seatId)
      if (removedIndex !== -1) {
        const selectedSeats = current.selectedSeats.filter((seat) => seat !== seatId)
        return { ...current, selectedSeats, seatGrade: summarizeSeatGrades(selectedSeats),
          attendees: current.attendees.filter((_, index) => index !== removedIndex) }
      }
      if (current.selectedSeats.length >= maxSelectableSeats) return current
      const selectedSeats = [...current.selectedSeats, seatId]
      return { ...current, selectedSeats, seatGrade: summarizeSeatGrades(selectedSeats) || seatGrade }
    })
  }

  const handleConfirm = () => {
    if (draft.selectedSeats.length > maxSelectableSeats) {
      toast({ title: "선택 제한", description: `현재 ${maxSelectableSeats}석까지 가능합니다. 선택 수량을 줄여주세요.`, variant: "destructive" })
      clearNavigationFeedback()
      return
    }
    if (!draft.selectedSeats.length) {
      toast({ title: "좌석 미선택", description: "좌석을 선택해주세요.", variant: "destructive" })
      clearNavigationFeedback()
      return
    }
    toast({ title: "좌석 선택 완료", description: `${draft.selectedSeats.length}개의 좌석을 선택했습니다.` })
    router.push(`/performances/${musical.id}/booking`)
  }

  return (
    <SeatSelectionWindow
      seatGrades={musical.seatGrades}
      selectedSeats={draft.selectedSeats}
      onSeatClick={handleSeatClick}
      onClearSeats={() => updateDraft(musical.id, (current) => ({
        ...current, selectedSeats: [], seatGrade: "", attendees: [], name: "", studentId: "", specialRequest: current.userMemo,
      }))}
      unavailableSeats={unavailableSeats}
      statistics={statistics}
      connectionStatus={connectionStatus}
      selectedSeatGrade={draft.seatGrade}
      onBack={() => router.push(`/performances/${musical.id}/booking`)}
      onConfirm={handleConfirm}
      musicalTitle={musical.title}
      seatViewLayout={seatViewLayout}
    />
  )
}
