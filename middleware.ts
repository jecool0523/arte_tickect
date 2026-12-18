import type { NextRequest } from "next/server"
import { refreshAuthSession } from "@/lib/server/supabase-middleware"

export async function middleware(request: NextRequest) {
  return refreshAuthSession(request)
}

export const config = {
  // Skip static files, public catalog pages, and public seat inventory reads:
  // they never read the server session, so middleware (and its auth refresh) is unnecessary.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|arte_logo\\.ico$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$|api/seats/|seat-views/?$|club/?$|reviews/?$|performances/?$|performances/[a-z0-9-]+/seat-view/?$|performances/[a-z0-9-]+/?$|$).*)"],
}
