import { Suspense } from "react"
import { getAllMusicals } from "@/data/musicals"
import { createServerClient } from "@/lib/server/supabase-admin"
import RecentReviewCarousel, { type RecentReviewItem } from "@/components/recent-review-carousel"
import type { MusicalInfo } from "@/types/musical"

const formatDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" })
const reviewBox = "rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
const reviewStatus = `${reviewBox} text-sm text-gray-600 dark:text-gray-300`

async function RecentReviews({ musicals }: { musicals?: MusicalInfo[] }) {
  const source = musicals?.length ? musicals : getAllMusicals()
  const titles = new Map(source.map(({ id, title }) => [id, title.replace(/[<>]/g, "")]))
  if (!titles.size) return <p className={reviewStatus}>아직 등록된 리뷰가 없습니다.</p>
  try {
    const { data: reviews, error } = await createServerClient().from("reviews")
      .select("id, musical_id, user_name, content, rating, created_at")
      .in("musical_id", [...titles.keys()])
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(8)
      .abortSignal(AbortSignal.timeout(2500))
    if (error) throw error
    if (!reviews?.length) return <p className={reviewStatus}>아직 등록된 리뷰가 없습니다.</p>

    const items: RecentReviewItem[] = reviews.map((review) => ({
      id: String(review.id),
      musicalTitle: titles.get(review.musical_id) ?? review.musical_id,
      userName: review.user_name,
      rating: review.rating,
      content: review.content,
      createdAt: review.created_at,
      dateLabel: review.created_at ? formatDate.format(new Date(review.created_at)) : null,
    }))
    return <RecentReviewCarousel reviews={items} />
  } catch {
    return <p className={reviewStatus}>리뷰를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>
  }
}

export default function HomeRecentReview({ musicals }: { musicals?: MusicalInfo[] }) {
  return (
    <section id="recent-review" aria-labelledby="home-review-heading" className="space-y-2 border-t border-gray-200 px-4 pb-6 pt-5 dark:border-gray-800 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="home-review-heading" className="text-xl font-bold text-gray-900 dark:text-white">최근 리뷰</h2>
      </div>
      <Suspense fallback={<p role="status" className={reviewStatus}>리뷰를 불러오는 중…</p>}>
        <RecentReviews musicals={musicals} />
      </Suspense>
    </section>
  )
}
