"use client"

import { useEffect, useRef } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import { Button } from "@/components/ui/button"

const noticeKey = "arte.home-feature-notice.v1"

export default function HomeVisitorNotice({ introReady = true, splashActive = false }: { introReady?: boolean; splashActive?: boolean }) {
  const { user, loading } = useAuth()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const shown = useRef(false)

  useEffect(() => {
    if (!introReady) return
    const dialog = dialogRef.current
    if (!dialog || loading) return
    if (user) {
      shown.current = true
      if (dialog.open) dialog.close()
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
      if (!dialog?.isConnected || dialog.open || shown.current) return
      dialog.showModal()
      shown.current = true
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
    <dialog ref={dialogRef} aria-labelledby="home-visitor-notice-title" className="m-auto max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-sm overflow-auto rounded-2xl border border-purple-100 bg-white p-5 text-gray-900 shadow-xl backdrop:bg-black/50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100">
      <p className="text-xs font-semibold text-purple-700 dark:text-purple-300">ARTE 티켓</p>
      <h2 id="home-visitor-notice-title" className="mt-1 text-xl font-bold">새로 추가된 기능</h2>
      <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
        <li>홈에서 가장 최근에 등록된 리뷰를 바로 볼 수 있어요.</li>
        <li>이용 안내의 ‘좌석별 시야’에서 공연별로 등록된 무대 사진을 확인할 수 있어요.</li>
        <li>위쪽 기능 카드에서 예약 내역, 공연 후원, 관리자 문의로 바로 갈 수 있어요.</li>
      </ul>
      <form method="dialog" className="mt-5">
        <Button type="submit" className="h-11 w-full bg-purple-600 font-semibold text-white hover:bg-purple-700">확인</Button>
      </form>
    </dialog>
  )
}
