import { type NextRequest, NextResponse } from "next/server"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { syncProfileFromAuth } from "@/lib/server/sync-profile"
import { isProfileComplete } from "@/lib/profile"
import { syncLegacyBookings } from "@/lib/server/profile-onboarding"

function safeNextPath(request: NextRequest) {
  const origin = request.nextUrl.origin
  try {
    const target = new URL(request.nextUrl.searchParams.get("next") || "/", origin)
    if (target.origin !== origin || target.pathname.startsWith("//")) return "/"
    return `${target.pathname}${target.search}${target.hash}`
  } catch {
    return "/"
  }
}

function redirectOnCallbackOrigin(location: string) {
  // The browser must stay on the origin that received the host-only session cookies.
  return new NextResponse(null, { status: 307, headers: { Location: location, "Cache-Control": "private, no-store" } })
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const next = safeNextPath(request)
  const referralToken = request.nextUrl.searchParams.get("ref")

  if (code) {
    const supabase = await createAuthServerClient()
    const { error, data } = await supabase.auth.exchangeCodeForSession(code)
    if (!error && data.user) {
      // Avatar sync (Google/Kakao metadata), the profile read, and invite-link
      // redemption are independent; run them together instead of chaining.
      const referralRequest = referralToken && /^[a-f0-9]{32,128}$/.test(referralToken)
        ? createServerClient().rpc("redeem_arte_referral", { p_user_id: data.user.id, p_token: referralToken })
        : null
      const [, { data: profile }, referralResult] = await Promise.all([
        syncProfileFromAuth(data.user.id, data.user),
        supabase.from("profiles")
          .select("username, display_name, student_id, contact_number, profile_completed_at").eq("id", data.user.id).maybeSingle(),
        referralRequest,
      ])
      // Invite links apply to new accounts at sign-in and can also upgrade existing accounts.
      if (referralResult) {
        const { data: redemption, error: referralError } = referralResult
        if (referralError || !redemption?.success) {
          console.error("Referral redemption skipped", { code: referralError?.code ?? redemption?.code })
        }
      }
      if (!isProfileComplete(profile)) {
        if (next.split(/[?#]/, 1)[0] !== "/profile") {
          const params = new URLSearchParams({ next })
          return redirectOnCallbackOrigin(`/profile/setup?${params}`)
        }
      }
      if (isProfileComplete(profile)) await syncLegacyBookings(data.user.id)

      return redirectOnCallbackOrigin(next)
    }
  }

  const params = new URLSearchParams({ error: "oauth_callback_failed", next })
  return redirectOnCallbackOrigin(`/login?${params}`)
}
