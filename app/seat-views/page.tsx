import type { Metadata } from "next"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import SitePageShell from "@/components/site-page-shell"
import { getSeatView } from "@/lib/seat-view"
import { getPublishedMusicals } from "@/lib/server/performances"

export const metadata: Metadata = { title: "좌석별 시야" }
export const dynamic = "force-dynamic"

export default async function SeatViewsPage() {
  const musicals = (await getPublishedMusicals()).filter(({ id, venue }) => getSeatView(id, venue))

  return (
    <SitePageShell title="좌석별 시야" active="home" backHref="/" backLabel="홈으로 돌아가기">
      <header className="mb-5">
        <p className="text-sm text-muted-foreground">공연을 선택해 좌석에서 바라본 무대 사진을 확인하세요.</p>
      </header>
      {musicals.length ? (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {musicals.map(({ id, title, venue }) => (
            <li key={id}>
              <Link href={`/performances/${id}/seat-view`} className="flex items-center justify-between gap-3 rounded-lg p-4 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-purple-500">
                <span>
                  <span className="block font-semibold">{title.replace(/[<>]/g, "")}</span>
                  <span className="block text-sm text-muted-foreground">{venue}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">아직 등록된 좌석 시야 사진이 없습니다.</p>
      )}
    </SitePageShell>
  )
}
