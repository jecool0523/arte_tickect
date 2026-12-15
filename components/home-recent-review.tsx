import { Suspense } from "react"
import { getAllMusicals } from "@/data/musicals"
import { createServerClient } from "@/lib/server/supabase-admin"

const formatDate = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" })
const reviewBox = "rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
const reviewStatus = `${reviewBox} text-sm text-gray-600 dark:text-gray-300`

async function LatestReview() {
  const titles = new Map(getAllMusicals().map(({ id, title }) => [id, title.replace(/[<>]/g, "")]))
  try {
    const { data: review, error } = await createServerClient().from("reviews")
      .select("musical_id, user_name, content, rating, created_at")
      .in("musical_id", [...titles.keys()])
      .order("created_at", { ascending: false, nullsFirst: false })
      .order("id", { ascending: false })
      .limit(1)
      .abortSignal(AbortSignal.timeout(2500))
      .maybeSingle()
    if (error) throw error
    if (!review) return <p className={reviewStatus}>아직 등록된 리뷰가 없습니다.</p>

    return (
      <article className={`${reviewBox} space-y-2`}>
        <h4 className="text-sm font-bold text-gray-900 dark:text-white">{titles.get(review.musical_id)}</h4>
        <div className="flex flex-wrap gap-x-3 text-xs text-gray-600 dark:text-gray-300">
          <span>{review.user_name}</span>
          <span>별점 {review.rating}/5</span>
          {review.created_at && <time dateTime={review.created_at}>{formatDate.format(new Date(review.created_at))}</time>}
        </div>
        <p className="whitespace-pre-wrap break-words text-sm text-gray-700 dark:text-gray-200">{review.content}</p>
      </article>
    )
  } catch {
    return <p className={reviewStatus}>리뷰를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>
  }
}

export default function HomeRecentReview() {
  return (
    <section id="recent-review" aria-labelledby="home-review-heading" className="space-y-2">
      <h3 id="home-review-heading" className="text-base font-bold text-gray-900 dark:text-white">최근 리뷰</h3>
      <Suspense fallback={<p role="status" className={reviewStatus}>리뷰를 불러오는 중…</p>}>
        <LatestReview />
      </Suspense>
    </section>
  )
}
