import type { Metadata } from "next"
import { notFound } from "next/navigation"
import PerformanceDetailPage from "@/components/performance-detail-page"
import { getSeatView } from "@/lib/seat-view"
import { getPublishedMusical } from "@/lib/server/performances"
export const dynamic = "force-dynamic"

type PerformancePageProps = { params: Promise<{ musicalId: string }> }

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
  return <PerformanceDetailPage musical={musical} hasSeatView={Boolean(getSeatView(musical.id, musical.venue))} />
}