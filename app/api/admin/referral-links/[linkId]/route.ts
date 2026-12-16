import { type NextRequest } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"
import { invalidMembershipOrigin, membershipResponse } from "@/lib/server/arte-membership-request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const statusSchema = z.object({ isActive: z.boolean() }).strict()
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const failures: Record<string, [number, string]> = {
  FORBIDDEN: [403, "관리자 권한이 필요합니다."],
  NOT_FOUND: [404, "추천인 링크를 찾을 수 없습니다."],
  EXHAUSTED: [409, "최대 가입 인원에 도달한 링크는 다시 활성화할 수 없습니다."],
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ linkId: string }> }) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return membershipResponse({ error: "로그인이 필요합니다." }, 401)
    const { data: isAdmin, error: adminError } = await auth.rpc("is_current_user_admin")
    if (adminError) return membershipResponse({ error: "관리자 권한을 확인하지 못했습니다." }, 503)
    if (isAdmin !== true) return membershipResponse({ code: "FORBIDDEN", error: "관리자 권한이 필요합니다." }, 403)
    if (invalidMembershipOrigin(request)) return membershipResponse({ error: "Invalid origin." }, 403)
    if (request.nextUrl.search) return membershipResponse({ error: "Query fields are not allowed." }, 400)
    const { linkId } = await params
    if (!uuidPattern.test(linkId)) return membershipResponse({ code: "NOT_FOUND", error: "추천인 링크를 찾을 수 없습니다." }, 404)
    const body = await readJsonBody(request, statusSchema, 1024)
    const supabase = createServerClient()
    const rate = await enforceRateLimit(supabase, request, { bucket: "admin-referral-link-status", limit: 20, windowSeconds: 60 }, user.id)
    if (rate.unavailable) return membershipResponse({ error: "잠시 후 다시 시도해주세요." }, 503)
    if (!rate.allowed) return membershipResponse({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." }, 429)
    const { data, error } = await supabase.rpc("set_arte_referral_link_active", {
      p_admin_id: user.id, p_link_id: linkId, p_is_active: body.isActive,
    })
    if (error || !data) return membershipResponse({ error: "추천인 링크 상태를 변경하지 못했습니다." }, 503)
    if (!data.success || !data.link) {
      const [status, message] = failures[data.code ?? ""] ?? [503, "추천인 링크 상태를 변경하지 못했습니다."]
      return membershipResponse({ error: message, code: data.code }, status)
    }
    return membershipResponse({ success: true, link: data.link })
  } catch (error) {
    if (error instanceof RequestBodyError) return membershipResponse({ error: error.message }, error.status)
    return membershipResponse({ error: "추천인 링크 상태를 변경하지 못했습니다." }, 503)
  }
}
