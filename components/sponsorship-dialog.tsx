"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { Heart, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

const presets = [
  { value: "5000", label: "5,000원" },
  { value: "10000", label: "10,000원" },
  { value: "20000", label: "20,000원" },
  { value: "50000", label: "50,000원" },
]
const optionClass = "min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-60"

export default function SponsorshipDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const submission = useRef<{ key: string; content: string } | null>(null)
  const [amount, setAmount] = useState("10000")
  const [customAmount, setCustomAmount] = useState("")
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [needsLogin, setNeedsLogin] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setError(""); setNotice(""); setNeedsLogin(false)
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const amountValue = amount === "custom" ? Number(customAmount.replace(/[^0-9]/g, "")) : Number(amount)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(""); setNotice(""); setNeedsLogin(false)
    if (!Number.isInteger(amountValue) || amountValue < 1000 || amountValue > 1_000_000) {
      setError("후원 금액은 1,000원부터 1,000,000원까지 입력해주세요.")
      return
    }
    const trimmed = message.trim()
    const content = `[아르떼 공연 후원 신청]\n희망 후원 금액: ${amountValue.toLocaleString("ko-KR")}원${trimmed ? `\n\n${trimmed}` : ""}`
    if (content.length > 2000) { setError("후원 메시지는 1,000자 이내로 입력해주세요."); return }
    if (!submission.current || submission.current.content !== content) submission.current = { key: crypto.randomUUID(), content }
    setBusy(true)
    try {
      const response = await fetch("/api/profile/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestKey: submission.current.key, content }),
      })
      const data = await response.json()
      if (response.status === 401) {
        setNeedsLogin(true)
        throw new Error(data.error || "로그인이 필요합니다.")
      }
      if (!response.ok || !data.success) throw new Error(data.error || "후원 신청을 접수하지 못했습니다.")
      submission.current = null
      setMessage("")
      setNotice("후원 신청이 접수되었습니다. 운영진이 확인 후 안내드릴게요.")
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close() }}
      aria-labelledby="sponsorship-dialog-title"
      className="m-auto max-h-[88dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl backdrop:bg-black/60 sm:p-6"
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-bold text-purple-700"><Heart aria-hidden="true" className="size-3.5 fill-current" />DIMI-ARTE</p>
          <h2 id="sponsorship-dialog-title" className="text-xl font-bold">아르떼 공연 후원</h2>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={() => dialogRef.current?.close()} className="h-10 shrink-0">닫기</Button>
      </div>
      <p className="text-sm leading-6 text-gray-600">아르떼의 공연 제작과 운영을 함께 응원해주세요. 후원 신청을 남기면 운영진이 확인 후 안내드려요.</p>

      <form onSubmit={submit} className="mt-4 space-y-4">
        <fieldset disabled={busy} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm font-medium text-gray-700">희망 후원 금액</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {presets.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  aria-pressed={amount === preset.value}
                  onClick={() => setAmount(preset.value)}
                  className={`${optionClass} ${amount === preset.value ? "border-purple-600 bg-purple-50 text-purple-700" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={amount === "custom"}
              onClick={() => setAmount("custom")}
              className={`${optionClass} w-full ${amount === "custom" ? "border-purple-600 bg-purple-50 text-purple-700" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              직접 입력
            </button>
            {amount === "custom" && (
              <div className="flex items-center gap-2">
                <input
                  aria-label="직접 입력 후원 금액"
                  inputMode="numeric"
                  value={customAmount}
                  onChange={(event) => setCustomAmount(event.target.value.replace(/[^0-9]/g, "").slice(0, 7))}
                  placeholder="예: 30000"
                  className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
                />
                <span className="shrink-0 text-sm text-gray-600">원</span>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sponsor-message" className="text-sm font-medium text-gray-700">후원 메시지 (선택)</Label>
            <Textarea
              id="sponsor-message"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="응원의 한마디를 남겨주세요."
              className="resize-y text-base"
            />
          </div>
          <p className="text-xs leading-5 text-gray-500">후원 신청 내용은 관리자에게만 전달되며, 내 문의 내역에서 답변을 확인할 수 있어요.</p>
        </fieldset>
        {notice && <p role="status" className="rounded-lg bg-purple-50 p-3 text-sm leading-6 text-purple-700">{notice}</p>}
        {error && (
          <div role="alert" className="space-y-2 rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">
            <p>{error}</p>
            {needsLogin && <Link href="/login?next=/" className="inline-block font-semibold underline underline-offset-4">로그인하러 가기</Link>}
          </div>
        )}
        <Button type="submit" disabled={busy} className="h-12 w-full rounded-lg bg-purple-600 font-semibold text-white hover:bg-purple-700">
          {busy ? <><Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />접수 중…</> : <><Heart aria-hidden="true" className="mr-2 size-4" />후원 신청하기</>}
        </Button>
      </form>
    </dialog>
  )
}
