"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, TicketCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"

export default function ApplyInviteButton({ token, label = "이 계정에 초대 코드 등록하기" }: { token: string; label?: string }) {
  const router = useRouter()
  const { toast } = useToast()
  const [pending, setPending] = useState(false)
  const [applied, setApplied] = useState(false)
  const [error, setError] = useState("")

  const apply = async () => {
    if (pending || applied) return
    setPending(true)
    setError("")
    try {
      const response = await fetch("/api/profile/referral", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }),
      })
      const data = await response.json()
      if (!response.ok || !data.success) throw new Error(data.error || "초대 코드를 등록하지 못했습니다.")
      setApplied(true)
      toast({ title: "초대 코드 등록 완료", description: "선예매 권한 계정으로 전환되었습니다." })
      router.refresh()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setPending(false)
    }
  }

  if (applied) {
    return <p role="status" className="flex items-center gap-2 rounded-lg bg-purple-50 p-3 text-sm font-medium text-purple-700"><TicketCheck aria-hidden="true" className="h-4 w-4" />선예매 권한이 등록되었습니다. 프로필에서 확인해주세요.</p>
  }
  return (
    <div className="space-y-2">
      <Button type="button" disabled={pending} onClick={() => void apply()} className="h-11 w-full bg-purple-600 font-semibold text-white hover:bg-purple-700">
        {pending ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" /> : <TicketCheck aria-hidden="true" className="mr-2 h-4 w-4" />}
        {pending ? "등록 중…" : label}
      </Button>
      {error && <p role="alert" className="arte-error-shake rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    </div>
  )
}
