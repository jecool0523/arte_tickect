"use client"

import type { ReactElement, ReactNode } from "react"
import { Button } from "@/components/ui/button"
import MobileSheet from "@/components/ui/mobile-sheet"

type LayerPopupProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  children: ReactNode
  trigger?: ReactElement
  confirmLabel?: string
}

// Shared modal layer: mobile bottom sheet (Vaul) / desktop dialog (Radix),
// with focus trap, Escape, backdrop dismissal and safe-area padding.
export default function LayerPopup({ open, onOpenChange, title, description, children, trigger, confirmLabel = "확인했어요" }: LayerPopupProps) {
  return (
    <MobileSheet
      open={open}
      onOpenChange={onOpenChange}
      trigger={trigger}
      title={title}
      description={description}
      footer={
        <Button type="button" onClick={() => onOpenChange(false)} className="h-11 w-full bg-purple-600 text-white hover:bg-purple-700">
          {confirmLabel}
        </Button>
      }
    >
      {children}
    </MobileSheet>
  )
}
