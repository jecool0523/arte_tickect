import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import SeatViewExplorer from "@/components/seat-view-explorer"
import { getSeatView } from "@/lib/seat-view"
import { getLiveMusical } from "@/lib/server/performances"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "좌석 시야", robots: { index: false, follow: true } }

export default async function SeatViewPage({ params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  const musical = await getLiveMusical(musicalId)
  if (!musical) notFound()
  const layout = getSeatView(musical.id, musical.venue)

  return (
    <main className="mx-auto min-h-[100dvh] w-full max-w-6xl space-y-5 px-4 py-6">
      <Link href={`/performances/${musical.id}`} className="text-sm font-medium underline underline-offset-4">공연 상세로 돌아가기</Link>
      <header>
        <p className="text-sm text-muted-foreground">{musical.title}</p>
        <h1 className="text-2xl font-bold">좌석 시야</h1>
        {layout && <p className="mt-1 text-sm text-muted-foreground">{layout.venue} · {layout.setup}</p>}
      </header>
      {layout ? <SeatViewExplorer layout={layout} /> : (
        <p className="rounded-xl border border-border p-4 text-sm text-muted-foreground">이 공연에는 아직 등록된 시야 사진이 없습니다.</p>
      )}
    </main>
  )
}
