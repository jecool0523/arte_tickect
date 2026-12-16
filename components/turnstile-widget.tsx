"use client"

import { useEffect, useRef } from "react"

type TurnstileApi = {
  render: (container: HTMLElement, options: {
    sitekey: string
    callback: (token: string) => void
    "expired-callback"?: () => void
    "error-callback"?: () => void
    theme?: "light" | "dark" | "auto"
    language?: string
  }) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window { turnstile?: TurnstileApi }
}

let scriptPromise: Promise<void> | null = null

function loadTurnstileScript() {
  if (typeof window !== "undefined" && window.turnstile) return Promise.resolve()
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script")
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => { scriptPromise = null; reject(new Error("Turnstile load failed")) }
      document.head.appendChild(script)
    })
  }
  return scriptPromise
}

export default function TurnstileWidget({ siteKey, onToken, resetKey }: {
  siteKey: string
  onToken: (token: string) => void
  resetKey: number
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken

  useEffect(() => {
    let cancelled = false
    let widgetId: string | null = null
    void loadTurnstileScript().then(() => {
      if (cancelled || !containerRef.current || !window.turnstile) return
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        theme: "light",
        language: "ko",
        callback: token => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(""),
        "error-callback": () => onTokenRef.current(""),
      })
    }).catch(() => onTokenRef.current(""))
    return () => {
      cancelled = true
      if (widgetId && window.turnstile) {
        try { window.turnstile.remove(widgetId) } catch { /* widget already gone */ }
      }
    }
  }, [siteKey, resetKey])

  return <div ref={containerRef} className="flex min-h-[65px] justify-center" data-testid="turnstile-widget" />
}
