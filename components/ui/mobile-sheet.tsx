"use client"

import { useId, type ReactElement, type ReactNode } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Drawer } from "vaul"
import { X } from "lucide-react"
import { useMediaQuery } from "@/hooks/use-media-query"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type MobileSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger?: ReactElement
  eyebrow?: ReactNode
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  showClose?: boolean
  handleOnly?: boolean
  contentClassName?: string
  bodyClassName?: string
}

const MOBILE_QUERY = "(max-width: 639px)"

const closeButtonClass =
  "-mr-1 -mt-1 shrink-0 rounded-full text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"

// Mobile: Vaul bottom sheet (drag handle, swipe/backdrop dismiss, safe-area padding).
// Desktop: the existing centered Radix dialog with the arte-modal motion.
export default function MobileSheet({
  open,
  onOpenChange,
  trigger,
  eyebrow,
  title,
  description,
  children,
  footer,
  showClose = true,
  handleOnly = false,
  contentClassName,
  bodyClassName,
}: MobileSheetProps) {
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const titleId = useId()
  const descriptionId = useId()
  const descriptionProps = description ? { "aria-describedby": descriptionId } : { "aria-describedby": undefined }

  if (isMobile) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange} handleOnly={handleOnly}>
        {trigger ? <Drawer.Trigger asChild>{trigger}</Drawer.Trigger> : null}
        <Drawer.Portal>
          <Drawer.Overlay className="arte-sheet-overlay fixed inset-0 z-50 bg-gray-950/50 backdrop-blur-sm" />
          <Drawer.Content
            {...descriptionProps}
            className={cn(
              "arte-sheet fixed inset-x-0 bottom-0 z-[60] mx-auto flex max-h-[88dvh] w-full flex-col rounded-t-3xl border-t border-gray-200 bg-white text-gray-900 shadow-2xl outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100",
              contentClassName,
            )}
          >
            <div className="flex shrink-0 justify-center pb-1 pt-3">
              <Drawer.Handle />
            </div>
            <div className="shrink-0 px-5 pb-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {eyebrow}
                  <Drawer.Title id={titleId} className="text-xl font-bold leading-7">{title}</Drawer.Title>
                  {description ? (
                    <Drawer.Description id={descriptionId} className="mt-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
                      {description}
                    </Drawer.Description>
                  ) : null}
                </div>
                {showClose ? (
                  <Drawer.Close asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label="닫기" className={closeButtonClass}>
                      <X className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </Drawer.Close>
                ) : null}
              </div>
            </div>
            <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]", bodyClassName)}>
              {children}
            </div>
            {footer ? (
              <div className="shrink-0 border-t border-gray-200 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 dark:border-gray-700">
                {footer}
              </div>
            ) : null}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay className="arte-modal-overlay fixed inset-0 z-50 bg-gray-950/50 backdrop-blur-sm" />
        <Dialog.Content
          {...descriptionProps}
          className={cn(
            "arte-modal fixed left-1/2 top-1/2 z-[60] flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-xl outline-none sm:p-6 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100",
            contentClassName,
          )}
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  {eyebrow}
                  <Dialog.Title id={titleId} className="text-xl font-bold leading-7">{title}</Dialog.Title>
                  {description ? (
                    <Dialog.Description id={descriptionId} className="mt-2 text-base leading-6 text-gray-600 dark:text-gray-300">
                      {description}
                    </Dialog.Description>
                  ) : null}
                </div>
                {showClose ? (
                  <Dialog.Close asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label="닫기" className={closeButtonClass}>
                      <X className="h-5 w-5" aria-hidden="true" />
                    </Button>
                  </Dialog.Close>
                ) : null}
              </div>
            </div>
            <div className={cn("min-h-0 flex-1 overflow-y-auto pt-4", bodyClassName)}>{children}</div>
            {footer ? <div className="shrink-0 pt-5">{footer}</div> : null}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
