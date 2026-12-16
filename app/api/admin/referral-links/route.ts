import { type NextRequest } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"
import { invalidMembershipOrigin, membershipResponse } from "@/lib/server/arte-membership-request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const createSchema = z.object({
  label: z.string().trim().min(1).max(80),
  maxUses: z.number().int().min(1).max(1000).nullable().optional(),
  kind: z.enum(["presale", "member"]).optional().default("presale"),
}).strict()

export async function GET(request: NextRequest) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return membershipResponse({ error: "로그인이 필요합니다." }, 401)
    const { data: isAdmin, error: adminError } = await auth.rpc("is_current_user_admin")
    if (adminError) return membershipResponse({ error: "관리자 권한을 확인하지 못했습니다." }, 503)
    if (isAdmin !== true) return membershipResponse({ code: "FORBIDDEN", error: "관리자 권한이 필요합니다." }, 403)
    if (request.nextUrl.search) return membershipResponse({ error: "Query fields are not allowed." }, 400)
    const supabase = createServerClient()
    const { data, error } = await supabase.rpc("list_arte_referral_links", { p_admin_id: user.id })
    if (error || !data) return membershipResponse({ error: "추천인 링크를 불러오지 못했습니다." }, 503)
    if (!data.success) return membershipResponse({ error: "추천인 링크를 불러오지 못했습니다.", code: data.code }, 503)
    return membershipResponse({ links: data.links ?? [] })
  } catch {
    return membershipResponse({ error: "추천인 링크를 불러오지 못했습니다." }, 503)
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return membershipResponse({ error: "로그인이 필요합니다." }, 401)
    const { data: isAdmin, error: adminError } = await auth.rpc("is_current_user_admin")
    if (adminError) return membershipResponse({ error: "관리자 권한을 확인하지 못했습니다." }, 503)
    if (isAdmin !== true) return membershipResponse({ code: "FORBIDDEN", error: "관리자 권한이 필요합니다." }, 403)
    if (invalidMembershipOrigin(request)) return membershipResponse({ error: "Invalid origin." }, 403)
    if (request.nextUrl.search) return membershipResponse({ error: "Query fields are not allowed." }, 400)
    const body = await readJsonBody(request, createSchema, 2048)
    const supabase = createServerClient()
    const rate = await enforceRateLimit(supabase, request, { bucket: "admin-referral-link-create", limit: 10, windowSeconds: 60 }, user.id)
    if (rate.unavailable) return membershipResponse({ error: "잠시 후 다시 시도해주세요." }, 503)
    if (!rate.allowed) return membershipResponse({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." }, 429)
    const { data, error } = await supabase.rpc("create_arte_referral_link", {
      p_admin_id: user.id, p_label: body.label, p_max_uses: body.maxUses ?? null, p_kind: body.kind,
    })
    if (error || !data) return membershipResponse({ error: "추천인 링크를 만들지 못했습니다." }, 503)
    if (!data.success || !data.link) {
      const status = data.code === "FORBIDDEN" ? 403 : data.code === "INVALID_INPUT" ? 400 : 503
      return membershipResponse({ error: "추천인 링크를 만들지 못했습니다.", code: data.code }, status)
    }
    return membershipResponse({ success: true, link: data.link }, 201)
  } catch (error) {
    if (error instanceof RequestBodyError) return membershipResponse({ error: error.message }, error.status)
    return membershipResponse({ error: "추천인 링크를 만들지 못했습니다." }, 503)
  }
}
