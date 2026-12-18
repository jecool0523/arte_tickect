import type { Metadata } from "next"
import { notFound } from "next/navigation"
import SeatViewExplorer from "@/components/seat-view-explorer"
import SitePageShell from "@/components/site-page-shell"
import { getSeatView } from "@/lib/seat-view"
import { getLiveMusical, getPublishedMusicals } from "@/lib/server/performances"

export const revalidate = 60
export const metadata: Metadata = { title: "좌석 시야", robots: { index: false, follow: true } }

// Public seat-view pages are static ISR; admin saves revalidate this path.
export async function generateStaticParams() {
  return (await getPublishedMusicals()).filter(({ id, venue }) => getSeatView(id, venue)).map(({ id }) => ({ musicalId: id }))
}

export default async function SeatViewPage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  const musical = await getLiveMusical(musicalId)
  if (!musical) notFound()
  const layout = getSeatView(musical.id, musical.venue)

  return (
    <SitePageShell
      title="좌석 시야"
      active="performances"
      backHref={`/performances/${musical.id}`}
      backLabel="공연 상세로 돌아가기"
      widthClass="max-w-6xl"
    >
      <header className="mb-5">
        <p className="text-sm text-muted-foreground">{musical.title}</p>
        {layout && <p className="mt-1 text-sm text-muted-foreground">{layout.venue} · {layout.setup}</p>}
      </header>
      {layout ? <SeatViewExplorer layout={layout} /> : (
        <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">이 공연에는 아직 등록된 시야 사진이 없습니다.</p>
      )}
    </SitePageShell>
  )
}
