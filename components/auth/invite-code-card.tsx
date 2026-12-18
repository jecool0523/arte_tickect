"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { KeyRound, Loader2, TicketCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useToast } from "@/hooks/use-toast"

const TOKEN_PATTERN = /^[a-f0-9]{32,128}$/

function extractInviteToken(value: string) {
  const trimmed = value.trim()
  if (TOKEN_PATTERN.test(trimmed.toLowerCase())) return trimmed.toLowerCase()
  try {
    const url = new URL(trimmed, "https://arte.local")
    const parts = url.pathname.split("/").filter(Boolean)
    if (parts.length === 2 && parts[0] === "join") {
      const token = parts[1].toLowerCase()
      if (TOKEN_PATTERN.test(token)) return token
    }
  } catch { /* not a URL */ }
  return null
}

export default function InviteCodeCard() {
  const router = useRouter()
  const { toast } = useToast()
  const [code, setCode] = useState("")
  const [pending, setPending] = useState(false)
  const [applied, setApplied] = useState(false)
  const [error, setError] = useState("")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (pending) return
    setError("")
    const token = extractInviteToken(code)
    if (!token) { setError("초대 코드 형식을 확인해주세요. 받은 초대 코드나 /join/... 링크를 붙여넣어 주세요."); return }
    setPending(true)
    try {
      const response = await fetch("/api/profile/referral", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      })
      const data = await response.json()
      if (!response.ok || !data.success) throw new Error(data.error || "초대 코드를 등록하지 못했습니다.")
      setApplied(true)
      setCode("")
      toast({ title: "초대 코드 등록 완료", description: "선예매 권한 계정으로 전환되었습니다." })
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="border-purple-200 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5 text-purple-600" aria-hidden="true" />초대 코드 등록</CardTitle>
        <p className="text-sm leading-6 text-gray-500">받은 초대 코드를 등록하면 지금 사용 중인 계정이 선예매 권한 계정으로 전환됩니다. 부원·관리자 권한은 부여되지 않아요.</p>
      </CardHeader>
      <CardContent>
        {applied ? (
          <p role="status" className="flex items-center gap-2 rounded-lg bg-purple-50 p-3 text-sm font-medium text-purple-700"><TicketCheck className="h-4 w-4" aria-hidden="true" />초대 코드가 등록되었습니다. 선예매 권한이 적용됐어요.</p>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="invite-code">초대 코드</Label>
              <Input id="invite-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={2048}
                placeholder="초대 코드 또는 /join/... 링크 붙여넣기" autoComplete="off" disabled={pending} className="h-11 text-base" />
            </div>
            {error && <p role="alert" className="arte-error-shake rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <Button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-purple-600 font-semibold text-white hover:bg-purple-700">
              {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="mr-2 h-4 w-4" aria-hidden="true" />}
              {pending ? "등록 중…" : "초대 코드 등록하기"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}
