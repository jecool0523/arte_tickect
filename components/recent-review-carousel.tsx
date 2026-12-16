"use client"

import { useEffect, useState } from "react"
import useEmblaCarousel from "embla-carousel-react"
import { ChevronLeft, ChevronRight } from "lucide-react"

export type RecentReviewItem = {
  id: string
  musicalTitle: string
  userName: string
  rating: number
  content: string
  createdAt: string | null
  dateLabel: string | null
}

const rotationMs = 7000
const motionQuery = "(prefers-reduced-motion: reduce)"
const controlClass = "flex h-11 w-11 items-center justify-center rounded-full text-purple-700 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500 dark:text-purple-200 dark:hover:bg-gray-700"

export default function RecentReviewCarousel({ reviews }: { reviews: RecentReviewItem[] }) {
  const canSlide = reviews.length > 1
  const [viewportRef, carousel] = useEmblaCarousel({
    loop: canSlide,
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
    if (!carousel || !canSlide || manuallyControlled || hovered || focused || reducedMotion) return
    const timer = window.setInterval(() => {
      if (!document.hidden) carousel.scrollNext()
    }, rotationMs)
    return () => window.clearInterval(timer)
  }, [carousel, canSlide, selected, manuallyControlled, hovered, focused, reducedMotion])

  return (
    <div
      aria-roledescription="캐러셀"
      className="rounded-xl"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <div ref={viewportRef} className="overflow-hidden">
        <div className="flex touch-pan-y">
          {reviews.map((review, index) => (
            <div key={review.id} className="min-w-0 flex-[0_0_100%]" aria-hidden={index !== selected}>
              <article className="flex h-full flex-col rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="break-keep text-sm font-bold text-gray-900 dark:text-white">{review.musicalTitle}</h4>
                  <span className="shrink-0 rounded-full bg-purple-50 px-2 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-400/10 dark:text-purple-200">별점 {review.rating}/5</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-gray-600 dark:text-gray-300">
                  <span>{review.userName}</span>
                  {review.createdAt && review.dateLabel && <time dateTime={review.createdAt}>{review.dateLabel}</time>}
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-700 dark:text-gray-200">{review.content}</p>
              </article>
            </div>
          ))}
        </div>
      </div>
      {canSlide && (
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className="flex items-center">
            {reviews.map((review, index) => (
              <button
                key={review.id}
                type="button"
                aria-label={`${index + 1}번째 리뷰 보기`}
                aria-current={index === selected ? "true" : undefined}
                className="group flex h-11 w-8 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500"
                onClick={() => { setManuallyControlled(true); carousel?.scrollTo(index) }}
              >
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-purple-300 group-hover:bg-purple-500 group-aria-[current=true]:w-5 group-aria-[current=true]:bg-purple-700 dark:bg-purple-400/50 dark:group-aria-[current=true]:bg-purple-300" />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="이전 리뷰"
              className={controlClass}
              onClick={() => { setManuallyControlled(true); carousel?.scrollPrev() }}
            >
              <ChevronLeft aria-hidden="true" className="size-5" />
            </button>
            <button
              type="button"
              aria-label="다음 리뷰"
              className={controlClass}
              onClick={() => { setManuallyControlled(true); carousel?.scrollNext() }}
            >
              <ChevronRight aria-hidden="true" className="size-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
