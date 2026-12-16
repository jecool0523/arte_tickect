"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowUpRight, Check, Copy, Heart, Loader2, Ticket } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { SPONSOR_TRANSFER, sponsorTossTransferLink } from "@/lib/sponsorship"

const presets = [
  { value: "5000", label: "5,000원" },
  { value: "10000", label: "10,000원" },
  { value: "20000", label: "20,000원" },
  { value: "50000", label: "50,000원" },
]
const optionClass = "min-h-11 rounded-lg border px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 disabled:opacity-60"

export default function SponsorshipDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [stage, setStage] = useState<"form" | "transfer">("form")
  const [amount, setAmount] = useState("10000")
  const [customAmount, setCustomAmount] = useState("")
  const [transferAmount, setTransferAmount] = useState(10000)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [needsLogin, setNeedsLogin] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setStage("form"); setError(""); setNeedsLogin(false); setCopied(false)
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  const amountValue = amount === "custom" ? Number(customAmount.replace(/[^0-9]/g, "")) : Number(amount)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError(""); setNeedsLogin(false)
    if (!Number.isInteger(amountValue) || amountValue < 1000 || amountValue > 1_000_000) {
      setError("후원 금액은 1,000원부터 1,000,000원까지 입력해주세요.")
      return
    }
    setBusy(true)
    try {
      const response = await fetch("/api/profile/sponsorships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountValue, message: message.trim() }),
      })
      const data = await response.json()
      if (response.status === 401) {
        setNeedsLogin(true)
        throw new Error(data.error || "로그인이 필요합니다.")
      }
      if (!response.ok || !data.success) throw new Error(data.error || "후원 신청을 접수하지 못했습니다.")
      setTransferAmount(data.sponsorship?.amount ?? amountValue)
      setStage("transfer")
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "잠시 후 다시 시도해주세요.")
    } finally {
      setBusy(false)
    }
  }

  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(SPONSOR_TRANSFER.accountNumber)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError("계좌번호를 복사하지 못했어요. 계좌번호를 직접 입력해주세요.")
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

      {stage === "form" ? (
        <>
          <p className="text-sm leading-6 text-gray-600">아르떼의 공연 제작과 운영을 함께 응원해주세요. 후원금은 아래 계좌로 보내면 돼요.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-purple-50 p-3 dark:bg-purple-950/30">
              <p className="flex items-center gap-1.5 text-xs font-bold text-purple-700 dark:text-purple-200"><Ticket aria-hidden="true" className="size-3.5" />공연 선예매 권한</p>
              <p className="mt-1 text-[11px] leading-4 text-purple-700/80 dark:text-purple-200/80">입금 확인 후 공연 선예매 권한을 드려요.</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/20">
              <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-200"><Heart aria-hidden="true" className="size-3.5 fill-current" />후원자 크레딧</p>
              <p className="mt-1 text-[11px] leading-4 text-amber-700/80 dark:text-amber-200/80">후원 금액만큼 프로필에 크레딧이 쌓여요.</p>
            </div>
          </div>
          <p className="mt-2 text-xs leading-5 text-gray-500">운영진이 입금을 확인하면 공연 선예매 권한과 후원자 크레딧이 지급돼요.</p>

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
            </fieldset>
            {error && (
              <div role="alert" className="space-y-2 rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">
                <p>{error}</p>
                {needsLogin && <Link href="/login?next=/" className="inline-block font-semibold underline underline-offset-4">로그인하러 가기</Link>}
              </div>
            )}
            <Button type="submit" disabled={busy} className="h-12 w-full rounded-lg bg-purple-600 font-semibold text-white hover:bg-purple-700">
              {busy ? <><Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />신청 중…</> : <><Heart aria-hidden="true" className="mr-2 size-4" />후원 신청하고 송금 링크 받기</>}
            </Button>
          </form>
        </>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-purple-200 bg-purple-50 p-4 dark:border-purple-900 dark:bg-purple-950/30">
            <p className="text-sm font-semibold text-purple-800 dark:text-purple-200">후원 신청이 접수되었습니다.</p>
            <p className="mt-1 text-sm leading-6 text-gray-600 dark:text-gray-300">아래 계좌로 <strong>{transferAmount.toLocaleString("ko-KR")}원</strong>을 송금해주세요.</p>
          </div>
          <dl className="space-y-2 rounded-xl border border-gray-200 p-4 text-sm">
            <div className="flex items-center justify-between gap-3"><dt className="text-gray-500">은행</dt><dd className="font-semibold">{SPONSOR_TRANSFER.bank}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-gray-500">예금주</dt><dd className="font-semibold">{SPONSOR_TRANSFER.holder}</dd></div>
            <div className="flex items-center justify-between gap-3"><dt className="text-gray-500">계좌번호</dt><dd className="font-semibold tracking-tight">{SPONSOR_TRANSFER.accountNumber}</dd></div>
            <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-2"><dt className="text-gray-500">송금 금액</dt><dd className="font-bold text-purple-700">{transferAmount.toLocaleString("ko-KR")}원</dd></div>
          </dl>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="h-12" onClick={() => void copyAccount()}>
              {copied ? <Check aria-hidden="true" className="mr-1.5 size-4 text-green-600" /> : <Copy aria-hidden="true" className="mr-1.5 size-4" />}
              {copied ? "복사됨" : "계좌번호 복사"}
            </Button>
            <Button asChild className="h-12 bg-purple-600 text-white hover:bg-purple-700">
              <a href={sponsorTossTransferLink(transferAmount)}>
                <ArrowUpRight aria-hidden="true" className="mr-1.5 size-4" />토스로 송금
              </a>
            </Button>
          </div>
          <p className="text-xs leading-5 text-gray-500">휴대폰에서는 토스 앱이 열리며 금액이 자동 입력돼요. PC에서는 계좌번호를 복사해 송금해주세요.</p>
          <p className="rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">입금이 확인되면 공연 선예매 권한과 후원자 크레딧 {transferAmount.toLocaleString("ko-KR")}이 지급돼요.</p>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-700">{error}</p>}
          <Button type="button" variant="outline" className="h-11 w-full" onClick={() => { setStage("form"); setError("") }}>다른 금액으로 다시 신청</Button>
        </div>
      )}
    </dialog>
  )
}
