import { createServerClient } from "@supabase/ssr"
import { type NextRequest, NextResponse } from "next/server"
import type { Database } from "@/types/supabase"

function getPublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !publishableKey) throw new Error("Supabase public environment variables are required.")
  return { url, publishableKey }
}

// Supabase stores the session under `sb-<project-ref>-auth-token` (chunked as .0/.1...).
function hasAuthSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some(({ name }) => /^sb-.*-auth-token(\.\d+)?$/.test(name))
}

// Routes that never read the server session: cached catalog pages and public reads.
// Skipping them avoids an Auth `getClaims()` round trip on every navigation/poll.
function isPublicRequest(request: NextRequest) {
  const { pathname } = request.nextUrl
  if (pathname === "/" || pathname === "/club" || pathname === "/reviews" || pathname === "/seat-views" || pathname === "/seat-views/") return true
  if (/^\/performances(?:\/[a-z0-9-]+(?:\/seat-view)?)?\/?$/.test(pathname)) return true
  if (pathname.startsWith("/api/seats/")) return true
  if (request.method === "GET" && pathname === "/api/reviews") return true
  return false
}

export async function refreshAuthSession(request: NextRequest) {
  // Anonymous requests have no session to refresh; skip the SSR client and the
  // auth round trip so public pages and API reads are not slowed down.
  if (isPublicRequest(request) || !hasAuthSessionCookie(request)) return NextResponse.next()
  let response = NextResponse.next({ request })
  const { url, publishableKey } = getPublicEnv()

  const supabase = createServerClient<Database>(
    url,
    publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, cacheHeaders) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
          Object.entries(cacheHeaders).forEach(([name, value]) => response.headers.set(name, value))
        },
      },
    },
  )

  // getClaims validates the JWT signature and refreshes an expired session when possible.
  await supabase.auth.getClaims()
  return response
}
