"use client"

import { useCallback, useEffect, useState } from "react"
import { Heart, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { AdminSponsorshipRequest } from "@/types/sponsorship"

export default function SponsorshipManager() {
  const [requests, setRequests] = useState<AdminSponsorshipRequest[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({})
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const refresh = useCallback(async () => {
    setLoading(true); setError("")
    try {
      const response = await fetch("/api/admin/sponsorships", { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "후원 신청을 불러오지 못했습니다.")
      setRequests(data.requests ?? []); setTotal(data.total ?? 0); setConfirmed({})
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally { setLoading(false) }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const review = async (row: AdminSponsorshipRequest, approve: boolean) => {
    if (busy || (approve && !confirmed[row.id])) return
    const amount = row.amount.toLocaleString("ko-KR")
    const name = row.displayName || row.email || "회원"
    if (!window.confirm(approve
      ? `${name}님의 ${amount}원 후원을 승인할까요?\n승인하면 공연 선예매 권한과 후원자 크레딧 ${amount}이 지급됩니다.`
      : `${name}님의 ${amount}원 후원 신청을 거절할까요?`)) return
    setBusy(row.id); setError(""); setNotice("")
    try {
      const response = await fetch("/api/admin/sponsorships", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sponsorshipId: row.id, approve, depositConfirmed: confirmed[row.id] === true }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "후원 신청을 처리하지 못했습니다.")
      setNotice(approve
        ? `승인 완료. 공연 선예매 권한과 후원자 크레딧 ${amount}을 지급했습니다.`
        : "후원 신청을 거절했습니다.")
      await refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally { setBusy(null) }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">후원 신청 {total}건</h2>
        <Button variant="outline" disabled={loading || !!busy} onClick={() => void refresh()}>
          <RefreshCw className="mr-2 h-4 w-4" />새로고침
        </Button>
      </div>
      <p className="text-sm leading-6 text-slate-600">
        실제 입금을 확인한 뒤 승인해주세요. 승인하면 해당 계정에 <strong>공연 선예매 권한</strong>과 <strong>후원자 크레딧(후원 금액)</strong>이 지급됩니다.
      </p>
      {notice && <p role="status" className="rounded-lg bg-purple-50 p-3 text-sm text-purple-700">{notice}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p role="status" className="py-8 text-sm text-slate-500">후원 신청을 불러오는 중…</p>
        : !error && requests.length === 0 ? <p className="py-8 text-sm text-slate-500">확인 대기 중인 후원 신청이 없습니다.</p>
        : requests.map(row => (
          <Card key={row.id} className="border-slate-200 bg-white">
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
                <span>{row.displayName || "이름 없음"} · {row.amount.toLocaleString("ko-KR")}원</span>
                {row.alreadyPresale && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">이미 선예매 권한 있음</span>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1 text-sm text-slate-600">
                <p className="break-all">이메일: {row.email || "이메일 없음"}</p>
                <p>학번: {row.studentId || "미등록"}</p>
                <p className="text-xs text-slate-500">신청일: {new Date(row.requestedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</p>
              </div>
              {row.message && (
                <p className="whitespace-pre-wrap break-words rounded-lg bg-purple-50 p-3 text-sm leading-6 text-purple-900">{row.message}</p>
              )}
              <label className="flex items-start gap-2 text-sm leading-6 text-slate-700">
                <input type="checkbox" className="mt-1 h-4 w-4 accent-purple-600" checked={confirmed[row.id] === true} disabled={!!busy || loading}
                  onChange={event => setConfirmed(current => ({ ...current, [row.id]: event.target.checked }))} />
                입금을 확인했습니다.
              </label>
              <div className="flex gap-2">
                <Button className="h-11 flex-1 bg-purple-600 text-white hover:bg-purple-700" disabled={!!busy || loading || !confirmed[row.id]}
                  onClick={() => void review(row, true)}>
                  <Heart className="mr-2 h-4 w-4" />후원 승인
                </Button>
                <Button variant="outline" className="h-11 flex-1" disabled={!!busy || loading} onClick={() => void review(row, false)}>거절</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      {total > requests.length && !loading && (
        <p className="text-sm text-slate-500">오래된 요청부터 최대 100건을 표시합니다. 처리 후 새로고침하면 다음 요청을 확인할 수 있어요.</p>
      )}
    </div>
  )
}
