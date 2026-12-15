"use client"

import { useEffect, useState } from "react"
import useEmblaCarousel from "embla-carousel-react"
import Link from "next/link"
import { ChevronLeft, ChevronRight, MessageCircle, Sparkles, Ticket } from "lucide-react"

const features = [
  { href: "/profile/bookings", title: "내 예약 내역", description: "예매한 공연과 모바일 티켓을 확인하세요.", action: "예약 내역 보기", icon: Ticket },
  { href: "/profile/membership", title: "아르떼 멤버십", description: "아르떼 멤버 인증을 신청하고 승인 상태를 확인하세요.", action: "멤버십 확인", icon: Sparkles },
  { href: "/profile/inquiries", title: "관리자 문의", description: "예매나 사이트 이용에 대해 문의하고 답변을 확인하세요.", action: "문의하기", icon: MessageCircle },
]

const rotationMs = 6000
const motionQuery = "(prefers-reduced-motion: reduce)"
const controlClass = "flex h-11 w-11 items-center justify-center rounded-full text-purple-700 hover:bg-purple-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500 dark:text-purple-200 dark:hover:bg-purple-400/15"

export default function HomeFeatureCarousel() {
  const [viewportRef, carousel] = useEmblaCarousel({
    loop: true,
    breakpoints: { [motionQuery]: { duration: 0 } },
  })
  const [selected, setSelected] = useState(0)
  const [manuallyControlled, setManuallyControlled] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(true)

  useEffect(() => {
    const media = window.matchMedia(motionQuery)
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])

  useEffect(() => {
    if (!carousel) return
    const update = () => setSelected(carousel.selectedScrollSnap())
    const takeControl = () => setManuallyControlled(true)
    update()
    carousel.on("select", update).on("reInit", update).on("pointerDown", takeControl)
    return () => {
      carousel.off("select", update).off("reInit", update).off("pointerDown", takeControl)
    }
  }, [carousel])

  useEffect(() => {
    if (!carousel || manuallyControlled || hovered || focused || reducedMotion) return
    const timer = window.setInterval(() => {
      if (!document.hidden) carousel.scrollNext()
    }, rotationMs)
    return () => window.clearInterval(timer)
  }, [carousel, selected, manuallyControlled, hovered, focused, reducedMotion])

  return (
    <section aria-labelledby="home-features" aria-roledescription="캐러셀" className="px-4 pt-2 sm:px-6">
      <h2 id="home-features" className="sr-only">사이트 기능</h2>
      <div
        className="relative overflow-hidden rounded-2xl border border-purple-100 bg-purple-50 dark:border-gray-700 dark:bg-gray-800"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
        }}
      >
        <div ref={viewportRef} className="overflow-hidden">
          <div className="flex touch-pan-y">
            {features.map(({ href, title, description, action, icon: Icon }, index) => (
              <div key={href} className="min-w-0 flex-[0_0_100%]" aria-hidden={index !== selected}>
                <Link
                  href={href}
                  prefetch={false}
                  draggable={false}
                  tabIndex={index === selected ? undefined : -1}
                  className="group grid h-full min-h-[220px] select-none grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-11 pb-12 pt-5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500 sm:min-h-[248px] sm:gap-8 sm:px-20"
                >
                  <div className="min-w-0">
                    <p className="mb-2 text-xs font-bold text-purple-700 dark:text-purple-300">ARTE 티켓</p>
                    <h3 className="break-keep text-2xl font-bold leading-tight tracking-tight text-gray-900 dark:text-white sm:text-4xl">{title}</h3>
                    <p className="mt-2 break-keep text-xs leading-relaxed text-gray-600 dark:text-gray-300 sm:text-sm">{description}</p>
                    <span className="mt-3 inline-flex items-center gap-1 break-keep text-sm font-semibold text-purple-700 group-hover:underline dark:text-purple-300">
                      {action} <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
                    </span>
                  </div>
                  <div aria-hidden="true" className="grid size-12 place-items-center rounded-xl border border-purple-200 bg-white/70 text-purple-600 dark:border-purple-400/30 dark:bg-purple-400/10 dark:text-purple-300 min-[360px]:size-[4.5rem] sm:size-28 sm:rounded-2xl">
                    <Icon strokeWidth={1.5} className="size-7 min-[360px]:size-9 sm:size-14" />
                  </div>
                </Link>
              </div>
            ))}
          </div>
        </div>
        <button type="button" aria-label="이전 카드" className={`${controlClass} absolute left-0 top-1/2 -translate-y-1/2 sm:left-3`} onClick={() => { setManuallyControlled(true); carousel?.scrollPrev() }}>
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>
        <button type="button" aria-label="다음 카드" className={`${controlClass} absolute right-0 top-1/2 -translate-y-1/2 sm:right-3`} onClick={() => { setManuallyControlled(true); carousel?.scrollNext() }}>
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
          {features.map(({ href, title }, index) => (
            <button
              key={href}
              type="button"
              aria-label={`${title} 카드 보기`}
              aria-current={index === selected ? "true" : undefined}
              className="group pointer-events-auto flex h-11 w-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500"
              onClick={() => { setManuallyControlled(true); carousel?.scrollTo(index) }}
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-purple-300 group-hover:bg-purple-500 group-aria-[current=true]:w-5 group-aria-[current=true]:bg-purple-700 dark:bg-purple-400/50 dark:group-aria-[current=true]:bg-purple-300" />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}