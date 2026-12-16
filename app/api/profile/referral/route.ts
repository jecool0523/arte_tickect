import { type NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const headers = { "Cache-Control": "private, no-store, no-cache, must-revalidate", Vary: "Cookie" }
const tokenSchema = z.object({
  token: z.string().trim().regex(/^[a-fA-F0-9]{32,128}$/).transform((value) => value.toLowerCase()),
}).strict()

function invalidOrigin(request: NextRequest) {
  const origin = request.headers.get("origin")
  return !!((origin && origin !== request.nextUrl.origin) || request.headers.get("sec-fetch-site") === "cross-site")
}

function failure(code?: string) {
  const errors: Record<string, [number, string]> = {
    INVALID_INPUT: [400, "초대 코드 형식을 확인해주세요."],
    INVALID_LINK: [404, "존재하지 않는 초대 코드입니다."],
    INACTIVE: [400, "비활성화된 초대 코드입니다."],
    EXHAUSTED: [400, "초대 코드의 최대 사용 인원에 도달했습니다."],
    NOT_ELIGIBLE: [403, "관리자 계정에는 초대 코드를 등록할 수 없습니다."],
    ALREADY_REDEEMED: [409, "이미 다른 초대 코드를 등록한 계정입니다."],
    ALREADY_PRESALE: [409, "이미 선예매 권한이 있는 계정입니다."],
    NEW_ACCOUNT_ONLY: [400, "부원 가입 링크는 새 계정에서만 사용할 수 있습니다."],
    USER_NOT_FOUND: [404, "프로필 정보를 찾을 수 없습니다."],
  }
  const [status, error] = errors[code || ""] || [400, "초대 코드를 등록하지 못했습니다."]
  return NextResponse.json({ code, error }, { status, headers })
}

export async function POST(request: NextRequest) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401, headers })
    if (invalidOrigin(request)) return NextResponse.json({ error: "Invalid origin." }, { status: 403, headers })
    if (request.nextUrl.search) return NextResponse.json({ error: "Query fields are not allowed." }, { status: 400, headers })
    const body = await readJsonBody(request, tokenSchema, 1024)
    const supabase = createServerClient()
    const rate = await enforceRateLimit(supabase, request, { bucket: "profile-invite-redeem", limit: 10, windowSeconds: 300 }, user.id)
    if (rate.unavailable) return NextResponse.json({ error: "잠시 후 다시 시도해주세요." }, { status: 503, headers })
    if (!rate.allowed) return NextResponse.json({ error: "요청이 너무 많습니다. 잠시 후 다시 시도해주세요." }, { status: 429, headers })
    const { data, error } = await supabase.rpc("redeem_arte_referral", { p_user_id: user.id, p_token: body.token })
    if (error || !data) {
      console.error("Profile invite redeem failed", { code: error?.code })
      return NextResponse.json({ error: "초대 코드를 등록하지 못했습니다. 잠시 후 다시 시도해주세요." }, { status: 503, headers })
    }
    if (!data.success) return failure(data.code)
    return NextResponse.json({
      success: true, kind: data.kind, existingAccount: data.existingAccount === true, alreadyApplied: data.alreadyRedeemed === true,
    }, { headers })
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status, headers })
    return NextResponse.json({ error: "초대 코드를 등록하지 못했습니다. 잠시 후 다시 시도해주세요." }, { status: 503, headers })
  }
}
