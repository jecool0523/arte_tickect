import "server-only"

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

export function getTurnstileSiteKey() {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || ""
}

// Enabled only when both the public site key and the server secret are configured.
export function isTurnstileEnabled() {
  return Boolean(getTurnstileSiteKey() && process.env.TURNSTILE_SECRET_KEY?.trim())
}

export type TurnstileVerification =
  | { ok: true; required: boolean }
  | { ok: false; required: true; code: "CAPTCHA_REQUIRED" | "CAPTCHA_FAILED" | "CAPTCHA_UNAVAILABLE" }

export async function verifyTurnstileToken(token: string | undefined, remoteIp?: string): Promise<TurnstileVerification> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim()
  if (!isTurnstileEnabled() || !secret) return { ok: true, required: false }
  if (!token || token.length > 4096) return { ok: false, required: true, code: "CAPTCHA_REQUIRED" }
  try {
    const body = new URLSearchParams({ secret, response: token })
    if (remoteIp) body.set("remoteip", remoteIp)
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    })
    const data = await response.json().catch(() => null) as { success?: boolean } | null
    if (!response.ok || data?.success !== true) {
      console.error("Booking captcha verification rejected", { status: response.status })
      return { ok: false, required: true, code: "CAPTCHA_FAILED" }
    }
    return { ok: true, required: true }
  } catch {
    console.error("Booking captcha verification unavailable")
    return { ok: false, required: true, code: "CAPTCHA_UNAVAILABLE" }
  }
}
