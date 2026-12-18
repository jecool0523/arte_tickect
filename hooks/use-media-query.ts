"use client"

import { useSyncExternalStore } from "react"

// SSR/first render uses the fallback (false); the real value syncs right after hydration,
// before any user-triggered popup can open.
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onStoreChange) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onStoreChange)
      return () => media.removeEventListener("change", onStoreChange)
    },
    () => window.matchMedia(query).matches,
    () => false,
  )
}
