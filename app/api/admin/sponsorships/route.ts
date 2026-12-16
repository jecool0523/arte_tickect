import { type NextRequest } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"
import { invalidSponsorshipOrigin, sponsorshipFailure, sponsorshipResponse } from "@/lib/server/sponsorship-request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const reviewSchema = z.object({
  sponsorshipId: z.string().uuid(),
  approve: z.boolean(),
  depositConfirmed: z.boolean().optional().default(false),
}).strict().refine(value => !value.approve || value.depositConfirmed, { message: "입금 확인을 먼저 체크해주세요." })

async function sponsorshipRequests(request: NextRequest, review: boolean) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return sponsorshipResponse({ error: "로그인이 필요합니다." }, 401)
    const { data: isAdmin, error: adminError } = await auth.rpc("is_current_user_admin")
    if (adminError) return sponsorshipResponse({ error: "관리자 권한을 확인하지 못했습니다." }, 503)
    if (isAdmin !== true) return sponsorshipFailure("FORBIDDEN")
    if (review && invalidSponsorshipOrigin(request)) return sponsorshipResponse({ error: "Invalid origin." }, 403)
    if (request.nextUrl.search) return sponsorshipResponse({ error: "Query fields are not allowed." }, 400)
    const supabase = createServerClient()
    if (review) {
      const body = await readJsonBody(request, reviewSchema, 2048)
      const rate = await enforceRateLimit(supabase, request, { bucket: "arte-sponsorship-review", limit: 20, windowSeconds: 60 }, user.id)
      if (rate.unavailable) return sponsorshipResponse({ error: "잠시 후 다시 시도해주세요." }, 503)
      if (!rate.allowed) return sponsorshipResponse({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." }, 429)
      const { data, error } = await supabase.rpc("review_arte_sponsorship", {
        p_admin_id: user.id, p_sponsorship_id: body.sponsorshipId, p_approve: body.approve,
      })
      if (error || !data) return sponsorshipResponse({ error: "후원 신청을 처리하지 못했습니다." }, 503)
      if (!data.success) return sponsorshipFailure(data.code)
      return sponsorshipResponse({ success: true, status: data.status })
    }
    const { data, error } = await supabase.rpc("list_arte_sponsorship_requests", { p_admin_id: user.id })
    if (error || !data) return sponsorshipResponse({ error: "후원 신청을 불러오지 못했습니다." }, 503)
    if (!data.success) return sponsorshipFailure(data.code)
    return sponsorshipResponse({ requests: data.requests, total: data.total })
  } catch (error) {
    if (error instanceof RequestBodyError) return sponsorshipResponse({ error: error.message }, error.status)
    return sponsorshipResponse({ error: "후원 신청을 처리하지 못했습니다." }, 503)
  }
}
export function GET(request: NextRequest) { return sponsorshipRequests(request, false) }
export function PATCH(request: NextRequest) { return sponsorshipRequests(request, true) }
