import Image from "next/image"
import Link from "next/link"
import { CheckCircle2, ChevronRight, Eye, Info, Ticket } from "lucide-react"
import AppBottomNav from "@/components/app-bottom-nav"
import HomeFeatureCarousel from "@/components/home-feature-carousel"
import HomeRecentReview from "@/components/home-recent-review"
import HomeIntro from "@/components/home-intro"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { arteIntroUrl } from "@/lib/arte-intro"
import { getPosterThumbnail } from "@/lib/poster-thumbnail"
import type { MusicalInfo } from "@/types/musical"

export default function HomeScreen({ musicals }: { musicals: MusicalInfo[] }) {
  return (
    <div className="flex h-[100dvh] w-full flex-col bg-gray-50 dark:bg-gray-900">
      <HomeIntro />
      <header className="shrink-0 bg-gray-50 dark:bg-gray-900">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2 sm:px-6">
          <h1 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
            <Image src="/arte_logo.webp" alt="" width={32} height={32} loading="eager" unoptimized className="shrink-0 rounded-lg bg-white" />
            아르떼
          </h1>
          <Button asChild size="icon" variant="ghost" className="h-11 w-11 rounded-full text-purple-700 hover:bg-purple-50 hover:text-purple-800 dark:text-purple-300 dark:hover:bg-gray-800">
            <Link href="/profile/bookings" prefetch={false} aria-label="내 예약 내역 보기">
              <Ticket aria-hidden="true" className="!size-5" />
            </Link>
          </Button>
        </div>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl">
          <HomeFeatureCarousel />

          <section aria-labelledby="performance-list-heading" className="pb-6 pt-4">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6">
              <h2 id="performance-list-heading" className="text-xl font-bold text-gray-900 dark:text-white">공연 목록</h2>
              <Link href="/performances" className="inline-flex min-h-11 items-center gap-1 rounded text-sm font-medium text-purple-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 dark:text-purple-300">
                전체 공연 보기 <ChevronRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
            {musicals.length ? (
              <div className="scrollbar-hide flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 pt-1 sm:scroll-px-6 sm:px-6">
                {musicals.map((musical, index) => (
                  <Link
                    key={musical.id}
                    href={`/performances/${musical.id}`}
                    className="group w-[38%] max-w-40 shrink-0 snap-start rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                  >
                    <div className="relative aspect-[620/877] w-full overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
                      <Image
                        src={getPosterThumbnail(musical.posterImage)}
                        alt=""
                        fill
                        unoptimized
                        // The first two posters sit in the initial viewport; lazy-loading
                        // them made the LCP image wait for hydration.
                        priority={index < 2}
                        fetchPriority={index < 2 ? "high" : undefined}
                        sizes="(min-width: 640px) 160px, 38vw"
                        className="object-cover"
                      />
                      {index === 0 && <Badge className="arte-featured-badge absolute left-2 top-2 bg-red-500 text-xs text-white">HOT</Badge>}
                    </div>
                    <div className="pt-2">
                      <h3 className="break-keep text-sm font-semibold text-gray-900 group-hover:text-purple-700 dark:text-white dark:group-hover:text-purple-300">{musical.title.replace(/[<>]/g, "")}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400">{musical.date}</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="px-4 py-4 text-sm text-gray-500 dark:text-gray-400 sm:px-6">표시할 공연이 없습니다.</p>
            )}
          </section>

          <HomeRecentReview musicals={musicals} />

          <section aria-labelledby="home-info-heading" className="space-y-3 border-t border-gray-200 px-4 pb-8 pt-5 dark:border-gray-800 sm:px-6">
            <h2 id="home-info-heading" className="text-xl font-bold text-gray-900 dark:text-white">이용 안내</h2>
            <Button asChild size="lg" className="w-full rounded-lg bg-purple-600 font-semibold text-white shadow-md hover:bg-purple-700">
              <Link href="/profile/bookings" prefetch={false} data-nav-trigger="">
                <CheckCircle2 aria-hidden="true" className="!size-5" />
                내 예약 내역 보기
              </Link>
            </Button>
            <Link href="/seat-views" prefetch={false} className="flex min-h-12 items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-900 hover:bg-purple-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500 dark:border-gray-700 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700">
              <Eye aria-hidden="true" className="size-5 text-purple-700 dark:text-purple-300" />
              좌석별 시야
              <ChevronRight aria-hidden="true" className="ml-auto size-4 text-gray-500 dark:text-gray-400" />
            </Link>
            <a
              href={arteIntroUrl}
              className="group relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-700 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-5 text-left shadow-lg shadow-gray-200 transition-all active:scale-[0.99] dark:shadow-none"
            >
              <div className="absolute right-0 top-0 -mr-6 -mt-6 h-32 w-32 rounded-full bg-purple-500/20 blur-2xl" />
              <div className="absolute bottom-0 left-0 -mb-6 -ml-6 h-24 w-24 rounded-full bg-indigo-500/10 blur-xl" />
              <div className="relative z-10 flex min-w-0 items-center justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <span className="mb-2 inline-block rounded-full border border-white/5 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-purple-400 backdrop-blur-sm">
                    DIMI-ARTE
                  </span>
                  <h3 className="arte-text-reveal text-lg font-bold leading-tight tracking-wide text-white">What is ARTE?</h3>
                  <p className="arte-text-reveal arte-text-reveal--second mt-1 text-xs font-medium text-gray-400">연극과 뮤지컬 동아리 소개</p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/10 text-white shadow-sm transition-all duration-300 group-hover:bg-white group-hover:text-black">
                  <Info aria-hidden="true" className="h-5 w-5" />
                </div>
              </div>
            </a>
          </section>
        </div>
      </main>

      <footer className="shrink-0 border-t border-gray-200 bg-gray-50/80 backdrop-blur-sm dark:border-gray-800 dark:bg-gray-900/80">
        <AppBottomNav active="home" />
      </footer>
    </div>
  )
}