"use client"

import { useCallback, useEffect, useState } from "react"
import { Copy, Link2, Loader2, Plus, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"
import type { ReferralLink } from "@/types/referral"

export default function ReferralLinkManager() {
  const { toast } = useToast()
  const [links, setLinks] = useState<ReferralLink[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [label, setLabel] = useState("")
  const [maxUses, setMaxUses] = useState("")
  const [kind, setKind] = useState<ReferralLink["kind"]>("presale")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [origin, setOrigin] = useState("")

  useEffect(() => { setOrigin(window.location.origin) }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/admin/referral-links", { cache: "no-store" })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "추천인 링크를 불러오지 못했습니다.")
      setLinks(data.links ?? [])
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void refresh() }, [refresh])

  const createLink = async () => {
    if (creating) return
    setError("")
    setNotice("")
    const trimmed = label.trim()
    if (!trimmed) { setError(kind === "member" ? "부원 구분이나 메모를 입력해주세요." : "추천인 이름이나 메모를 입력해주세요."); return }
    let parsedMaxUses: number | null = null
    if (maxUses.trim()) {
      const value = Number(maxUses.trim())
      if (!Number.isInteger(value) || value < 1 || value > 1000) { setError("최대 가입 인원은 1~1000 사이의 정수로 입력해주세요."); return }
      parsedMaxUses = value
    }
    setCreating(true)
    try {
      const response = await fetch("/api/admin/referral-links", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: trimmed, maxUses: parsedMaxUses, kind }),
      })
      const data = await response.json()
      if (!response.ok || !data.link) throw new Error(data.error || "가입 링크를 만들지 못했습니다.")
      setLinks(current => [data.link, ...current.filter(link => link.id !== data.link.id)])
      setLabel("")
      setMaxUses("")
      setNotice(kind === "member"
        ? "부원 가입 링크를 만들었습니다. 새로 가입한 부원이 프로필에 명단과 같은 이름·학번을 입력하면 관리자 승인 없이 바로 부원으로 승인됩니다. 신뢰할 수 있는 부원에게만 공유하세요."
        : "추천인 링크를 만들었습니다. 링크를 공유하면 새로 가입하는 계정에 선예매 권한만 부여됩니다.")
      toast({ title: kind === "member" ? "부원 가입 링크 생성 완료" : "추천인 링크 생성 완료", description: data.link.label })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setCreating(false)
    }
  }

  const toggleActive = async (link: ReferralLink) => {
    if (pendingId) return
    setPendingId(link.id)
    setError("")
    setNotice("")
    try {
      const response = await fetch(`/api/admin/referral-links/${link.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !link.isActive }),
      })
      const data = await response.json()
      if (!response.ok || !data.link) throw new Error(data.error || "추천인 링크 상태를 변경하지 못했습니다.")
      setLinks(current => current.map(row => row.id === link.id ? data.link : row))
      toast({ title: data.link.isActive ? "추천인 링크 활성화" : "추천인 링크 비활성화", description: link.label })
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setPendingId(null)
    }
  }

  const copyLink = async (link: ReferralLink) => {
    const url = `${origin || window.location.origin}/join/${link.token}`
    try {
      await navigator.clipboard.writeText(url)
      toast({ title: "추천인 링크 복사 완료", description: url })
    } catch {
      toast({ title: "링크를 복사하지 못했습니다", description: "링크를 길게 눌러 직접 복사해주세요.", variant: "destructive" })
    }
  }

  const formatDate = (dateStr: string) => new Date(dateStr).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900">추천인 링크</h2>
        <Button variant="outline" disabled={loading || !!pendingId} onClick={() => void refresh()}>
          <RefreshCw className="mr-2 h-4 w-4" />새로고침
        </Button>
      </div>
      <p className="text-sm leading-6 text-slate-600">
        <strong>추천인 링크</strong>는 새로 가입한 계정에 <strong>선예매 권한만</strong> 부여합니다. <strong>부원 가입 링크</strong>는 프로필 이름·학번이 부원 명단과 일치하는 새 계정을 관리자 승인 없이 <strong>아르떼 부원으로 바로 승인</strong>하며, 공연 관리·선예매 무제한 권한이 함께 부여됩니다. 두 링크 모두 기존에 가입한 계정에는 적용되지 않습니다.
      </p>
      <Card className="border-slate-200 bg-white">
        <CardHeader><CardTitle className="text-base">새 가입 링크 만들기</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>가입 유형</Label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" aria-pressed={kind === "presale"} onClick={() => setKind("presale")}
                className={`min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors ${kind === "presale" ? "border-purple-600 bg-purple-50 text-purple-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                선예매 추천 링크
              </button>
              <button type="button" aria-pressed={kind === "member"} onClick={() => setKind("member")}
                className={`min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors ${kind === "member" ? "border-purple-600 bg-purple-50 text-purple-700" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                부원 가입 링크 (자동 승인)
              </button>
            </div>
            <p className="text-xs leading-5 text-slate-500">
              {kind === "member"
                ? "부원 명단에 있는 이름·학번과 일치하는 새 계정만 자동 승인됩니다. 링크를 받은 사람이 누구나 부원이 될 수 있으므로 신뢰할 수 있는 부원에게만 공유하고, 유출 시 비활성화하세요."
                : "선예매만 가능한 계정을 만들 때 사용합니다. 부원·관리자 권한은 부여되지 않습니다."}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <div className="space-y-2">
              <Label htmlFor="referral-label">{kind === "member" ? "부원 구분 또는 메모" : "추천인 이름 또는 메모"}</Label>
              <Input id="referral-label" maxLength={80} value={label} onChange={event => setLabel(event.target.value)} placeholder={kind === "member" ? "예: 2026 부원 초대" : "예: 제시원"} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="referral-max-uses">최대 가입 인원 (선택)</Label>
              <Input id="referral-max-uses" type="number" min={1} max={1000} value={maxUses} onChange={event => setMaxUses(event.target.value)} placeholder="비워두면 제한 없음" />
            </div>
            <Button disabled={creating} onClick={() => void createLink()} className="bg-purple-600 text-white hover:bg-purple-700">
              {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
              {kind === "member" ? "부원 가입 링크 만들기" : "추천인 링크 만들기"}
            </Button>
          </div>
          {notice && <p role="status" className="rounded-lg bg-purple-50 p-3 text-sm text-purple-700">{notice}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-purple-600" /></div>
      ) : links.length === 0 ? (
        <p className="py-8 text-sm text-slate-500">아직 만든 추천인 링크가 없습니다.</p>
      ) : links.map(link => {
        const exhausted = link.maxUses !== null && link.usedCount >= link.maxUses
        const url = `${origin}/join/${link.token}`
        const kindLabel = link.kind === "member" ? "부원 가입" : "추천인"
        const statusLabel = exhausted ? "마감" : link.isActive ? "활성" : "비활성"
        return (
          <Card key={link.id} className="border-slate-200 bg-white">
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-purple-600" />
                  <h3 className="text-base font-semibold text-slate-900">{link.label}</h3>
                  <Badge variant={link.kind === "member" ? "default" : "secondary"}>{kindLabel}</Badge>
                  <Badge variant={exhausted || !link.isActive ? "outline" : "default"}>{statusLabel}</Badge>
                </div>
                <span className="text-xs text-slate-500">{formatDate(link.createdAt)}</span>
              </div>
              <p className="text-sm text-slate-600">
                가입 {link.usedCount}명{link.maxUses !== null ? ` / 최대 ${link.maxUses}명` : " · 인원 제한 없음"}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input readOnly value={url || `/join/${link.token}`} aria-label={`${link.label} ${kindLabel} 링크`} className="font-mono text-xs" />
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => void copyLink(link)} className="shrink-0"><Copy className="mr-2 h-4 w-4" />복사</Button>
                  {!exhausted && (
                    <Button type="button" variant="outline" disabled={pendingId === link.id} onClick={() => void toggleActive(link)} className="shrink-0">
                      {pendingId === link.id ? "변경 중..." : link.isActive ? "비활성화" : "다시 활성화"}
                    </Button>
                  )}
                </div>
              </div>
              {exhausted && <p className="text-xs text-slate-500">최대 가입 인원에 도달해 더 이상 사용할 수 없습니다.</p>}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
