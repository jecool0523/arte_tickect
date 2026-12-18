"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import dynamic from "next/dynamic"
import Image from "next/image"
import Link from "next/link"
import { ArrowLeft, User } from "lucide-react"
import AppBottomNav from "@/components/app-bottom-nav"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getCastThumbnail, getPosterHero } from "@/lib/poster-thumbnail"
import type { MusicalInfo } from "@/types/musical"
import type { PublicReviewRow } from "@/types/supabase"

const ReviewSection = dynamic(() => import("@/components/review-section"), {
  loading: () => <p role="status" className="py-6 text-center text-sm text-gray-500">리뷰를 불러오는 중…</p>,
})

interface MusicalDetailProps {
  musicalInfo: MusicalInfo
  onNavigateBack: () => void
  onNavigateToBooking: () => void
  isCheckingBookingPeriod?: boolean
  seatViewHref?: string
  initialReviews?: PublicReviewRow[]
}

const tabs = ["공연정보", "캐스트", "기대평/관람후기"] as const
type DetailTab = (typeof tabs)[number]

function compactNameLength(value: string) {
  return Array.from(value.replace(/\s/g, "")).length
}

function castRoleClass(name: string) {
  const length = compactNameLength(name)
  if (length >= 8) return "text-[10px] leading-[1.3]"
  if (length >= 6) return "text-[11px] leading-[1.3]"
  return "text-xs leading-[1.35]"
}

function castNameClass(name: string) {
  const length = compactNameLength(name)
  if (length >= 8) return "text-sm leading-snug"
  if (length >= 6) return "text-[15px] leading-snug"
  return "text-base leading-snug"
}

export default function MusicalDetail({
  musicalInfo,
  onNavigateBack,
  onNavigateToBooking,
  isCheckingBookingPeriod = false,
  seatViewHref,
  initialReviews,
}: MusicalDetailProps) {
  const hasBooking = isKnownMusicalId(musicalInfo.id)
  const [activeTab, setActiveTab] = useState<DetailTab>("공연정보")
  const visibleTabs: DetailTab[] = tabs.filter((tab) => hasBooking || tab !== "기대평/관람후기")
  const activeTabKey = visibleTabs.includes(activeTab) ? activeTab : visibleTabs[0]
  const tabsBarRef = useRef<HTMLDivElement | null>(null)
  const tabButtonRefs = useRef<Partial<Record<DetailTab, HTMLButtonElement | null>>>({})

  const placeTabsPill = useCallback(() => {
    const bar = tabsBarRef.current
    const activeButton = tabButtonRefs.current[activeTabKey]
    const pill = bar?.querySelector<HTMLElement>(".arte-tabs-pill")
    if (!bar || !activeButton || !pill) return
    pill.style.transform = `translateX(${activeButton.offsetLeft}px)`
    pill.style.width = `${activeButton.offsetWidth}px`
  }, [activeTabKey])
  const placeTabsPillRef = useRef(placeTabsPill)
  placeTabsPillRef.current = placeTabsPill

  // Slide between tabs on change; snap without transition on first paint and resize.
  useEffect(() => {
    placeTabsPill()
  }, [placeTabsPill])

  useEffect(() => {
    const bar = tabsBarRef.current
    if (!bar) return
    const snap = () => {
      bar.classList.remove("is-ready")
      placeTabsPillRef.current()
      void bar.querySelector<HTMLElement>(".arte-tabs-pill")?.offsetWidth
      requestAnimationFrame(() => bar.classList.add("is-ready"))
    }
    snap()
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(snap)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  const renderCastList = () => musicalInfo.cast.length ? (
    <div className="space-y-6">
      <div className="-mx-5 flex items-center space-x-4 overflow-x-auto px-5 pb-2">
        {musicalInfo.cast.map((castMember) => (
          <div key={`${castMember.name}-${castMember.actor}`} className="w-20 shrink-0 text-center">
            <div className="mx-auto h-16 w-16 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
              {castMember.image ? (
                <Image
                  src={getCastThumbnail(castMember.image || "/placeholder.svg")}
                  alt={castMember.name}
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  sizes="64px"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <User className="h-8 w-8 text-gray-400" />
                </div>
              )}
            </div>
            <p className="mt-2 break-words text-sm font-medium text-gray-900 dark:text-white">{castMember.actor}</p>
            <p className={`mx-auto mt-0.5 max-w-full break-words text-center text-gray-600 dark:text-gray-400 ${castRoleClass(castMember.name)}`}>{castMember.name}</p>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        {musicalInfo.cast.map((castMember) => (
          <Card key={`${castMember.name}-${castMember.actor}`} className="border border-gray-200 dark:border-gray-700">
            <CardContent className="p-4">
              <div className="mb-2 flex items-center gap-3">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                  {castMember.image ? (
                    <Image
                      src={getCastThumbnail(castMember.image || "/placeholder.svg")}
                      alt={castMember.name}
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      sizes="40px"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <User className="h-5 w-5 text-gray-400" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className={`break-words font-bold text-gray-900 dark:text-white ${castNameClass(castMember.name)}`}>{castMember.name}</h4>
                  <p className="break-words text-sm text-gray-600 dark:text-gray-400">{castMember.actor}</p>
                </div>
              </div>
              {castMember.intro && (
                <div className="rounded border-l-4 border-purple-500 bg-gray-50 p-3 dark:bg-gray-800">
                  <p className="text-sm italic text-gray-700 dark:text-gray-300">&ldquo;{castMember.intro}&rdquo;</p>
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  ) : <p className="text-sm text-gray-600 dark:text-gray-300">배역별 캐스트 정보는 아직 공개되지 않았습니다.</p>

  return (
    <div className="relative flex h-[100dvh] w-full flex-col overflow-hidden bg-white dark:bg-gray-900">
      <header className="sticky top-0 z-20 bg-white/90 shadow-sm backdrop-blur-sm dark:bg-gray-900/90">
        <div className="flex items-center p-4">
          <Button onClick={onNavigateBack} variant="ghost" size="icon" className="rounded-full p-2 hover:bg-gray-100 dark:hover:bg-gray-800">
            <ArrowLeft className="h-5 w-5 text-gray-900 dark:text-white" />
          </Button>
          <h1 className="flex-1 pr-10 text-center text-lg font-bold text-gray-900 dark:text-white">{musicalInfo.title}</h1>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto pb-6">
        <div className="relative mx-4 mt-3 overflow-hidden rounded-2xl sm:mx-5">
          <div className="relative h-80 w-full overflow-hidden bg-gray-200 dark:bg-gray-800">
            <Image src={getPosterHero(musicalInfo.posterImage || "/placeholder.svg")} alt={musicalInfo.title} fill priority fetchPriority="high" sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
          </div>
          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-4">
            <h2 className="text-3xl font-bold text-white">{musicalInfo.title}</h2>
            <p className="mt-1 text-sm text-gray-200">{musicalInfo.date}</p>
          </div>
        </div>

        <div className="p-5">
          <div className="space-y-3 rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 dark:border-gray-700">
              <div className="font-semibold text-gray-600 dark:text-gray-400">장소</div>
              <div className="text-right text-gray-900 dark:text-white">{musicalInfo.venue}</div>
            </div>
            <div className="flex items-center justify-between border-b border-gray-200 pb-3 dark:border-gray-700">
              <div className="font-semibold text-gray-600 dark:text-gray-400">관람시간</div>
              <div className="text-right text-gray-900 dark:text-white">{musicalInfo.runtime}</div>
            </div>
            <div className="flex items-center justify-between">
              <div className="font-semibold text-gray-600 dark:text-gray-400">관람연령</div>
              <div className="text-right text-gray-900 dark:text-white">{musicalInfo.ageRating}</div>
            </div>
          </div>

          <div ref={tabsBarRef} role="tablist" aria-label="공연 상세 정보" className="arte-tabs mt-6">
            <span className="arte-tabs-pill" aria-hidden="true" />
            {visibleTabs.map((tab) => (
              <button
                key={tab}
                ref={(node) => { tabButtonRefs.current[tab] = node }}
                type="button"
                role="tab"
                aria-selected={activeTabKey === tab}
                onClick={() => setActiveTab(tab)}
                className={`arte-tab flex-1 rounded-lg py-2.5 text-center text-sm font-medium ${
                  activeTabKey === tab
                    ? "font-semibold text-purple-700 dark:text-purple-300"
                    : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="h-2.5 bg-gray-100 dark:bg-gray-800" />

        <div className="p-5">
          {activeTabKey === "공연정보" && (
            <div>
              <h3 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">작품 소개</h3>
              <p className="mb-6 leading-relaxed text-gray-700 dark:text-gray-300">{musicalInfo.synopsis}</p>
              <div className="mb-8 grid grid-cols-2 gap-3">
                {musicalInfo.highlights.map((highlight) => (
                  <div key={highlight} className="rounded-lg bg-gray-50 p-3 text-center dark:bg-gray-800">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{highlight}</p>
                  </div>
                ))}
              </div>
              <h3 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">캐스트 정보</h3>
              {renderCastList()}
            </div>
          )}

          {activeTabKey === "캐스트" && (
            <div>
              <h3 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">캐스트 정보</h3>
              {renderCastList()}
            </div>
          )}

          {hasBooking && activeTabKey === "기대평/관람후기" && (
            <div>
              <h3 className="mb-4 text-lg font-bold text-gray-900 dark:text-white">기대평/관람후기</h3>
              <ReviewSection key={musicalInfo.id} musicalId={musicalInfo.id} initialReviews={initialReviews} />
            </div>
          )}
        </div>
      </main>

      <footer className="z-30 shrink-0 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-gray-700 dark:bg-gray-900">
        <div className="flex gap-2 px-4 pb-2 pt-3">
          {seatViewHref && (
            <Button asChild variant="outline" className="h-12 shrink-0 rounded-lg">
              <Link href={seatViewHref} data-nav-trigger="">좌석 시야 보기</Link>
            </Button>
          )}
          <Button
            data-nav-trigger=""
            onClick={onNavigateToBooking}
            disabled={!hasBooking || isCheckingBookingPeriod}
            className="h-12 min-w-0 flex-1 rounded-lg bg-purple-600 px-5 text-base font-bold tracking-wide text-white shadow-lg transition-colors duration-200 hover:bg-purple-700"
          >
            {!hasBooking ? "예매 일정 미정" : isCheckingBookingPeriod ? "예매 기간 확인 중..." : "예매하기"}
          </Button>
        </div>

        <AppBottomNav active="performances" />
      </footer>
    </div>
  )
}