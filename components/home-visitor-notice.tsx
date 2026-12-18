"use client"

import { useEffect, useRef, useState } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"
import MobileSheet from "@/components/ui/mobile-sheet"

const noticeKey = "arte.home-feature-notice.v1"

export default function HomeVisitorNotice({ introReady = true, splashActive = false }: { introReady?: boolean; splashActive?: boolean }) {
  const { user, loading } = useAuth()
  const [open, setOpen] = useState(false)
  const shown = useRef(false)

  useEffect(() => {
    if (!introReady || loading) return
    if (user) {
      shown.current = true
      setOpen(false)
      return
    }
    if (shown.current) return
    try {
      if (localStorage.getItem(noticeKey)) return
    } catch {
      // If storage is unavailable, show at most once for this mount.
    }

    const splash = splashActive ? document.getElementById("home-splash") : null
    function showWhenIntroClears(event?: AnimationEvent) {
      if (event && event.target !== splash) return
      if (splash) {
        const style = getComputedStyle(splash)
        if (style.display !== "none" && style.visibility !== "hidden") return
      }
      if (shown.current) return
      shown.current = true
      setOpen(true)
      try { localStorage.setItem(noticeKey, "seen") } catch { /* Storage may be disabled. */ }
    }

    splash?.addEventListener("animationend", showWhenIntroClears)
    splash?.addEventListener("animationcancel", showWhenIntroClears)
    const frame = requestAnimationFrame(() => showWhenIntroClears())
    return () => {
      cancelAnimationFrame(frame)
      splash?.removeEventListener("animationend", showWhenIntroClears)
      splash?.removeEventListener("animationcancel", showWhenIntroClears)
    }
  }, [loading, user, introReady, splashActive])

  return (
    <MobileSheet
      open={open}
      onOpenChange={setOpen}
      eyebrow={<p className="mb-1 text-xs font-semibold text-purple-700 dark:text-purple-300">ARTE 티켓</p>}
      title="새로 추가된 기능"
      showClose={false}
      contentClassName="sm:max-w-sm"
    >
      <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
        <li>홈에서 가장 최근에 등록된 리뷰를 바로 볼 수 있어요.</li>
        <li>이용 안내의 ‘좌석별 시야’에서 공연별로 등록된 무대 사진을 확인할 수 있어요.</li>
        <li>위쪽 기능 카드에서 예약 내역, 공연 후원, 관리자 문의로 바로 갈 수 있어요.</li>
      </ul>
      <Button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-5 h-11 w-full bg-purple-600 font-semibold text-white hover:bg-purple-700"
      >
        확인
      </Button>
    </MobileSheet>
  )
}
