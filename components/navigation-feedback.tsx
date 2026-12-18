"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { clearNavigationFeedback, markNavigationPending, NAV_TRIGGER_ATTR } from "@/lib/navigation-feedback"

const PENDING_ATTR = "data-nav-pending"
// If a navigation is cancelled or fails silently, never leave a button stuck in pending state.
const SAFETY_TIMEOUT_MS = 12000

export default function NavigationFeedback() {
  const pathname = usePathname()

  useEffect(() => {
    clearNavigationFeedback()
  }, [pathname])

  useEffect(() => {
    let timeout: number | undefined
    const scheduleClear = () => {
      window.clearTimeout(timeout)
      timeout = window.setTimeout(clearNavigationFeedback, SAFETY_TIMEOUT_MS)
    }
    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>(`[${NAV_TRIGGER_ATTR}]`) : null
      if (!target) return
      if (target.getAttribute("aria-disabled") === "true" || (target instanceof HTMLButtonElement && target.disabled)) return
      if (target.hasAttribute(PENDING_ATTR)) {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (target instanceof HTMLAnchorElement) {
        if ((target.target && target.target !== "_self") || target.hasAttribute("download")) return
        const href = target.getAttribute("href")
        if (!href || href.startsWith("#")) return
        const url = new URL(href, window.location.href)
        if (url.origin !== window.location.origin) return
        if (url.pathname === window.location.pathname && url.search === window.location.search) return
      }
      markNavigationPending(target)
      scheduleClear()
    }
    document.addEventListener("click", handleClick, true)
    return () => {
      document.removeEventListener("click", handleClick, true)
      window.clearTimeout(timeout)
    }
  }, [])

  return null
}
