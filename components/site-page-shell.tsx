import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import AppBottomNav from "@/components/app-bottom-nav"
import { Button } from "@/components/ui/button"

export default function SitePageShell({
  title,
  children,
  active,
  backHref = "/",
  backLabel = "홈으로 돌아가기",
  widthClass = "max-w-3xl",
}: {
  title: string
  children: ReactNode
  active: "home" | "performances" | "club" | "profile"
  backHref?: string
  backLabel?: string
  widthClass?: string
}) {
  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-gray-50 text-gray-900">
      <header className="z-20 shrink-0 border-b border-gray-200 bg-white shadow-sm">
        <div className="mx-auto flex max-w-3xl items-center p-4">
          <Button asChild variant="ghost" size="icon" className="shrink-0 rounded-full hover:bg-gray-100">
            <Link href={backHref} aria-label={backLabel}><ArrowLeft className="h-5 w-5" /></Link>
          </Button>
          <h1 className="min-w-0 flex-1 pr-10 text-center text-lg font-bold">{title}</h1>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className={`mx-auto w-full ${widthClass}`}>{children}</div>
      </main>
      <footer className="z-30 shrink-0 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]">
        <AppBottomNav active={active} />
      </footer>
    </div>
  )
}
