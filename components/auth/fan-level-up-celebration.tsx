"use client"

import { Award, Sparkles } from "lucide-react"
import ConfettiBurst from "@/components/confetti-burst"
import LayerPopup from "@/components/layer-popup"
import type { FanLevelUpEvent } from "@/lib/fan-experience"

export default function FanLevelUpCelebration({ event, onClose }: { event: FanLevelUpEvent | null; onClose: () => void }) {
  const open = event !== null
  return (
    <>
      <ConfettiBurst active={open} />
      <LayerPopup
        open={open}
        onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}
        title="팬 등급이 올랐어요!"
        description={event ? `${event.previousLevel}에서 ${event.level} 등급으로 올라갔어요.` : ""}
        confirmLabel="신나요!"
      >
        {event && (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-2xl border border-purple-200 bg-gradient-to-br from-purple-600 via-purple-500 to-fuchsia-500 px-5 py-7 text-center text-white shadow-sm">
              <Sparkles aria-hidden="true" className="absolute left-4 top-4 h-5 w-5 text-white/70" />
              <Sparkles aria-hidden="true" className="absolute bottom-5 right-5 h-4 w-4 text-white/60" />
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-white/20 ring-4 ring-white/25">
                <Award aria-hidden="true" className="h-8 w-8" />
              </div>
              <p className="mt-3 text-xs font-semibold text-purple-100">새로운 팬 등급</p>
              <p className="mt-1 text-2xl font-extrabold tracking-tight">{event.level}</p>
              <p className="mt-2 text-sm text-purple-50">{event.previousLevel} → {event.level}</p>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-purple-50 px-4 py-3 text-sm">
              <span className="text-gray-600">현재 팬 경험치</span>
              <strong className="text-purple-700">{event.totalXp.toLocaleString("ko-KR")} XP</strong>
            </div>
            <p className="text-center text-sm leading-6 text-gray-600">꾸준히 예약하고 리뷰를 남겨준 덕분이에요. 앞으로도 팬 경험치가 계속 쌓여요!</p>
          </div>
        )}
      </LayerPopup>
    </>
  )
}
