import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const headers = { "Cache-Control": "private, no-store, no-cache, must-revalidate", Vary: "Cookie" }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })

const deleteReviewSchema = z.object({ reviewId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict()
const failures: Record<string, [number, string]> = {
  FORBIDDEN: [403, "관리자 권한이 필요합니다."],
  NOT_FOUND: [404, "리뷰를 찾을 수 없습니다."],
  INVALID_INPUT: [400, "리뷰 정보를 확인해주세요."],
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return json({ error: "로그인이 필요합니다." }, 401)
    const { data: isAdmin, error: adminError } = await auth.rpc("is_current_user_admin")
    if (adminError) return json({ error: "관리자 권한을 확인하지 못했습니다." }, 503)
    if (isAdmin !== true) return json({ error: "관리자 권한이 필요합니다." }, 403)

    const origin = request.headers.get("origin")
    if ((origin && origin !== request.nextUrl.origin) || request.headers.get("sec-fetch-site") === "cross-site")
      return json({ error: "Invalid origin." }, 403)

    const { reviewId } = await readJsonBody(request, deleteReviewSchema, 1_024)
    const supabase = createServerClient()
    const rate = await enforceRateLimit(supabase, request, {
      bucket: "admin-review-delete",
      limit: 30,
      windowSeconds: 60,
    }, user.id)
    if (rate.unavailable) return json({ error: "Rate limiting is unavailable." }, 503)
    if (!rate.allowed) return json({ error: "Too many requests." }, 429)

    // The RPC rechecks the administrator's current DB role under a row lock.
    const { data, error } = await supabase.rpc("admin_delete_review", { p_admin_id: user.id, p_review_id: reviewId })
    if (error || !data) {
      console.error("Admin delete review RPC failed", { code: error?.code })
      return json({ error: "리뷰 삭제를 처리하지 못했습니다." }, 503)
    }
    if (!data.success) {
      const [status, message] = failures[data.code || ""] || [400, "리뷰 삭제를 처리하지 못했습니다."]
      return json({ error: message, code: data.code }, status)
    }
    return json({ success: true })
  } catch (error) {
    if (error instanceof RequestBodyError) return json({ error: error.message }, error.status)
    console.error("Admin delete review failed")
    return json({ error: "리뷰 삭제를 처리하지 못했습니다." }, 500)
  }
}

export async function GET() {
  return json({ error: "Method not allowed." }, 405)
}
