"use client"

import type React from "react"
import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { CircleAlert, Loader2 } from "lucide-react"
import { summarizeSeatGrades } from "@/lib/seat-map"
import BookingForm from "@/components/booking-form"
import TurnstileWidget from "@/components/turnstile-widget"
import SitePageShell from "@/components/site-page-shell"
import { useBookingDrafts } from "@/components/booking-draft-provider"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useToast } from "@/hooks/use-toast"
import type { BookingAccess } from "@/lib/booking-access"
import type { BookingAttendee } from "@/lib/booking-draft"
import type { MusicalInfo } from "@/types/musical"

type BookingStatus = "checking" | "open" | "closed" | "error"

type BookingPeriodResponse = {
  success?: boolean
  isOpen?: boolean
  code?: string
  authenticated?: boolean
  isBeforeStart?: boolean
  presale?: boolean
  presaleLimit?: number | null
  presaleRemaining?: number | null
  startTime?: string
  endTime?: string
  message?: string
  error?: string
}

function formatKoreaDateTime(value?: string) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(date)
}

function bookingPeriodLabel(startTime?: string, endTime?: string) {
  const startLabel = formatKoreaDateTime(startTime)
  const endLabel = formatKoreaDateTime(endTime)
  return startLabel && endLabel ? `${startLabel} ~ ${endLabel}` : ""
}

function allowanceFrom(limit?: number | null, remaining?: number | null) {
  return typeof limit === "number" && typeof remaining === "number" ? { limit, remaining } : null
}

function initialViewState(access?: BookingAccess) {
  if (!access) {
    return {
      status: "checking" as BookingStatus,
      blockMessage: "현재는 일반 예매 기간이 아닙니다.",
      needsLogin: false,
      isPresale: false,
      allowance: null as { limit: number; remaining: number } | null,
      bookingPeriod: "",
    }
  }
  return {
    status: (access.isOpen ? "open" : "closed") as BookingStatus,
    blockMessage: access.isOpen ? "현재는 일반 예매 기간이 아닙니다." : (access.message || "현재는 일반 예매 기간이 아닙니다."),
    needsLogin: access.isBeforeStart === true && access.authenticated !== true,
    isPresale: access.presale === true,
    allowance: allowanceFrom(access.presaleLimit, access.presaleRemaining),
    bookingPeriod: bookingPeriodLabel(access.startTime, access.endTime),
  }
}

export default function BookingRoutePage({ musical, turnstileSiteKey, initialAccess }: { musical: MusicalInfo; turnstileSiteKey?: string; initialAccess?: BookingAccess }) {
  const router = useRouter()
  const { toast } = useToast()
  const { hydrated, getDraft, updateDraft, clearDraft, setCompletion } = useBookingDrafts()
  const draft = getDraft(musical.id)
  const initial = initialViewState(initialAccess)
  const [status, setStatus] = useState<BookingStatus>(initial.status)
  const [blockMessage, setBlockMessage] = useState(initial.blockMessage)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [needsLogin, setNeedsLogin] = useState(initial.needsLogin)
  const [isPresale, setIsPresale] = useState(initial.isPresale)
  const [allowance, setAllowance] = useState<{ limit: number; remaining: number } | null>(initial.allowance)
  const [bookingPeriod, setBookingPeriod] = useState(initial.bookingPeriod)
  const [turnstileToken, setTurnstileToken] = useState("")
  const [turnstileAttempt, setTurnstileAttempt] = useState(0)

  useEffect(() => {
    if (!hydrated) return
    let cancelled = false

    // The server already resolved the booking window for this render; reuse it
    // instead of blocking the form behind a second client round trip.
    if (initialAccess) {
      updateDraft(musical.id, { accessGranted: initialAccess.isOpen === true })
      return
    }

    const checkBookingPeriod = async () => {
      setStatus("checking")
      updateDraft(musical.id, { accessGranted: false })
      try {
        const response = await fetch(`/api/booking-period/${musical.id}?t=${Date.now()}`, { cache: "no-store" })
        const data = (await response.json().catch(() => ({}))) as BookingPeriodResponse
        if (cancelled) return

        if (!response.ok || !data.success) {
          setStatus("error")
          setBlockMessage(data.error || data.message || "예매 기간을 확인할 수 없습니다.")
          return
        }

        setNeedsLogin(data.isBeforeStart === true && data.authenticated !== true)
        setIsPresale(data.presale === true)
        setBookingPeriod(bookingPeriodLabel(data.startTime, data.endTime))
        setAllowance(allowanceFrom(data.presaleLimit, data.presaleRemaining))
        if (data.isOpen) {
          updateDraft(musical.id, { accessGranted: true })
          setStatus("open")
          return
        }

        updateDraft(musical.id, { accessGranted: false })

        setBlockMessage(data.message || "현재는 일반 예매 기간이 아닙니다.")
        setStatus("closed")
      } catch {
        if (!cancelled) {
          setStatus("error")
          setBlockMessage("예매 기간을 확인할 수 없습니다. 잠시 후 다시 시도해주세요.")
        }
      }
    }

    void checkBookingPeriod()
    return () => {
      cancelled = true
    }
  }, [hydrated, initialAccess, musical.id, updateDraft])

  const handleInputChange = useCallback(
    (field: string, value: string | number | boolean) => updateDraft(musical.id, { [field]: value }),
    [musical.id, updateDraft],
  )

  const handleAttendeesChange = useCallback(
    (attendees: BookingAttendee[]) => updateDraft(musical.id, { attendees }),
    [musical.id, updateDraft],
  )

  const handleBookingSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft.selectedSeats.length || !draft.name || !draft.studentId) {
      toast({ title: "입력 오류", description: "필수 항목을 모두 입력해주세요.", variant: "destructive" })
      return
    }
    if (turnstileSiteKey && !turnstileToken) {
      toast({ title: "자동 예매 방지 인증", description: "인증을 완료한 뒤 다시 시도해주세요.", variant: "destructive" })
      return
    }

    setIsSubmitting(true)
    try {
      if (isPresale && allowance && draft.selectedSeats.length > allowance.remaining)
        throw new Error(`선예매는 ${allowance.remaining}장까지 가능합니다. 좌석 선택을 수정해주세요.`)
      const selectedSeatGrade = summarizeSeatGrades(draft.selectedSeats)
      const response = await fetch(`/api/bookings/${musical.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-cache", "X-ARTE-Booking-Client": "web" },
        cache: "no-store",
        body: JSON.stringify({
          name: draft.name,
          studentId: draft.studentId,
          seatGrade: selectedSeatGrade,
          selectedSeats: draft.selectedSeats,
          specialRequest: draft.specialRequest,
          ...(turnstileToken ? { turnstileToken } : {}),
        }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        if (data.code === "PRESALE_LIMIT_EXCEEDED") {
          if (typeof data.presaleLimit === "number" && typeof data.presaleRemaining === "number")
            setAllowance({ limit: data.presaleLimit, remaining: data.presaleRemaining })
          // Keep attendee data and seats so the user can reduce the selection.
          throw new Error(data.error || "선예매 한도를 모두 사용했습니다. 예매 내역을 확인해주세요.")
        }
        if (response.status === 409 && Array.isArray(data.conflictSeats)) {
          const conflicts = new Set<string>(data.conflictSeats)
          updateDraft(musical.id, (current) => {
            const selectedSeats = current.selectedSeats.filter((seat) => !conflicts.has(seat))
            return {
              ...current,
              selectedSeats,
              seatGrade: summarizeSeatGrades(selectedSeats),
            }
          })
          toast({ title: "좌석 충돌", description: "이미 예매된 좌석을 선택에서 제외했습니다.", variant: "destructive" })
          router.push(`/performances/${musical.id}/booking/seats`)
          return
        }

        if (response.status === 401 || response.status === 403) {
          updateDraft(musical.id, { accessGranted: false })
          setNeedsLogin(data.code === "AUTH_REQUIRED")
          setBlockMessage(data.error || "현재는 예매 기간이 아닙니다.")
          setStatus("closed")
          toast({ title: "예매 불가", description: data.error || "현재는 예매 기간이 아닙니다.", variant: "destructive" })
          return
        }

        throw new Error(data.error || "예매 처리 중 오류가 발생했습니다.")
      }

      if (!data.success) throw new Error(data.error || "예매에 실패했습니다.")

      setCompletion(musical.id, {
        shareToken: typeof data.shareToken === "string" ? data.shareToken : null,
        ticket: {
          bookingId: data.bookingId,
          bookingDate: data.bookingDate,
          name: draft.name,
          studentId: draft.studentId,
          seatGrade: selectedSeatGrade,
          selectedSeats: draft.selectedSeats,
          musicalTitle: musical.title,
          musicalDate: musical.date,
          musicalTime: musical.time,
          venue: musical.venue,
        },
      })
      clearDraft(musical.id)
      window.dispatchEvent(new Event("arte-fan-activity-changed"))
      toast({ title: data.presale ? "선예매 완료" : "예매 완료", description: data.message || "예매 신청이 완료되었습니다." })
      router.replace(`/performances/${musical.id}/booking/complete`)
    } catch (error) {
      toast({ title: "예매 실패", description: error instanceof Error ? error.message : "잠시 후 다시 시도해주세요.", variant: "destructive" })
    } finally {
      setIsSubmitting(false)
      if (turnstileSiteKey) {
        setTurnstileToken("")
        setTurnstileAttempt(current => current + 1)
      }
    }
  }

  if (!hydrated || status === "checking") {
    return (
      <SitePageShell title="예매 정보 입력" active="performances" backHref={`/performances/${musical.id}`} backLabel="공연 상세로 돌아가기">
        <BookingRouteState icon={<Loader2 className="h-10 w-10 animate-spin text-purple-600" />} title="예매 정보를 확인하고 있습니다." />
      </SitePageShell>
    )
  }

  if (status === "error") {
    return (
      <SitePageShell title="예매 정보 입력" active="performances" backHref={`/performances/${musical.id}`} backLabel="공연 상세로 돌아가기">
        <BookingRouteState
          icon={<CircleAlert className="h-12 w-12 text-red-500" />}
          title="예매 정보를 불러오지 못했습니다."
          description={blockMessage}
          action={<Button data-nav-trigger="" onClick={() => window.location.reload()} className="bg-purple-600 text-white">다시 시도</Button>}
        />
      </SitePageShell>
    )
  }

  if (status === "closed") {
    return (
      <SitePageShell title="예매 정보 입력" active="performances" backHref={`/performances/${musical.id}`} backLabel="공연 상세로 돌아가기">
        <div className="flex min-h-[60dvh] items-center justify-center p-4">
          <Card className="w-full max-w-lg border border-gray-200 bg-white shadow-lg">
            <CardContent className="space-y-5 pt-6 text-center">
              <CircleAlert className="mx-auto h-14 w-14 text-red-500" />
              <div>
                <h1 className="text-xl font-bold text-gray-900">지금은 예매할 수 없습니다.</h1>
                <p className="mt-2 text-sm leading-6 text-gray-600">{blockMessage}</p>
                {bookingPeriod && <p className="mt-2 text-sm leading-6 text-gray-500">예매 기간: {bookingPeriod}</p>}
              </div>
              {needsLogin && <Button data-nav-trigger="" onClick={() => router.push(`/login?next=/performances/${musical.id}/booking`)} className="w-full bg-purple-600 text-white">로그인하고 선예매 권한 확인하기</Button>}
              {!needsLogin && <Button data-nav-trigger="" variant="outline" onClick={() => router.push("/profile/bookings")} className="w-full">내 예약 내역 보기</Button>}
              <Button data-nav-trigger="" variant="outline" onClick={() => router.push(`/performances/${musical.id}`)} className="w-full">공연 정보로 돌아가기</Button>
            </CardContent>
          </Card>
        </div>
      </SitePageShell>
    )
  }

  return (
    <>
    {isPresale && <div role="status" className="bg-purple-50 px-4 py-3 text-center text-sm font-medium text-purple-700">
      {allowance ? `부원 선예매: 공연별 ${allowance.limit}장 · 현재 ${allowance.remaining}장 예매 가능` : "계정의 선예매 권한으로 예매 중입니다."}
    </div>}
    <BookingForm
      musicalInfo={musical}
      bookingData={draft}
      selectedSeats={draft.selectedSeats}
      attendees={draft.attendees}
      userMemo={draft.userMemo}
      onInputChange={handleInputChange}
      onAttendeesChange={handleAttendeesChange}
      onUserMemoChange={(userMemo) => updateDraft(musical.id, { userMemo })}
      onNavigateToSeatSelection={() => router.push(`/performances/${musical.id}/booking/seats`)}
      onSubmit={handleBookingSubmit}
      onBack={() => router.push(`/performances/${musical.id}`)}
      isSubmitting={isSubmitting}
      captchaSlot={turnstileSiteKey ? (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          onToken={setTurnstileToken}
          resetKey={turnstileAttempt}
        />
      ) : undefined}
    />
    </>
  )
}

function BookingRouteState({ icon, title, description, action }: { icon: React.ReactNode; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[60dvh] items-center justify-center p-4">
      <div className="max-w-md text-center">
        <div className="mb-4 flex justify-center">{icon}</div>
        <h1 className="text-lg font-bold text-gray-900">{title}</h1>
        {description && <p className="mt-2 text-sm text-gray-600">{description}</p>}
        {action && <div className="mt-5">{action}</div>}
      </div>
    </div>
  )
}
