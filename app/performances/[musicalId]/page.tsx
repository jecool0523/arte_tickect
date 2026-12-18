import type { Metadata } from "next"
import { notFound } from "next/navigation"
import PerformanceDetailPage from "@/components/performance-detail-page"
import { isKnownMusicalId } from "@/lib/musical-config"
import { getSeatView } from "@/lib/seat-view"
import { getPublishedMusical, getPublishedMusicals } from "@/lib/server/performances"
import { getPublicReviews } from "@/lib/server/reviews"
export const revalidate = 60

type PerformancePageProps = { params: Promise<{ musicalId: string }> }

// Pre-render the known catalog at build time so detail pages are CDN-cached;
// DB-only performances not listed here are still rendered on demand.
export async function generateStaticParams() {
  return (await getPublishedMusicals()).map(({ id }) => ({ musicalId: id }))
}

export async function generateMetadata({ params }: PerformancePageProps): Promise<Metadata> {
  const { musicalId } = await params
  const musical = await getPublishedMusical(musicalId)
  if (!musical) return { title: "공연을 찾을 수 없음" }

  return {
    title: musical.title.replace(/[<>]/g, "").trim(),
    description: musical.synopsis,
    openGraph: {
      title: musical.title,
      description: musical.synopsis,
      images: [musical.posterImage],
    },
    twitter: {
      card: "summary_large_image",
      title: musical.title,
      description: musical.synopsis,
      images: [musical.posterImage],
    },
  }
}

export default async function PerformancePage({ params }: PerformancePageProps) {
  const { musicalId } = await params
  const musical = await getPublishedMusical(musicalId)
  if (!musical) notFound()
  // The review tab is client-lazy; including the list in this ISR render removes
  // an /api/reviews round trip (and DB query) every time the tab is opened.
  const initialReviews = isKnownMusicalId(musical.id)
    ? await getPublicReviews(musical.id).catch(() => undefined)
    : undefined
  return <PerformanceDetailPage musical={musical} hasSeatView={Boolean(getSeatView(musical.id, musical.venue))} initialReviews={initialReviews} />
}
