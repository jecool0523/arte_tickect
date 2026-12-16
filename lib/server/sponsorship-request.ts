import "server-only"
import { type NextRequest, NextResponse } from "next/server"

export const sponsorshipHeaders = { "Cache-Control": "private, no-store, no-cache, must-revalidate", Vary: "Cookie" }

export function sponsorshipResponse(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: sponsorshipHeaders })
}

export function invalidSponsorshipOrigin(request: NextRequest) {
  const origin = request.headers.get("origin")
  return !!((origin && origin !== request.nextUrl.origin) || request.headers.get("sec-fetch-site") === "cross-site")
}

export function sponsorshipFailure(code?: string) {
  const errors: Record<string, [number, string]> = {
    FORBIDDEN: [403, "관리자 권한이 필요합니다."],
    SELF_APPROVAL_FORBIDDEN: [403, "본인의 후원 신청은 직접 승인할 수 없습니다."],
    NOT_FOUND: [404, "후원 신청을 찾을 수 없습니다."],
    ALREADY_REVIEWED: [409, "이미 처리된 후원 신청입니다. 목록을 새로고침해주세요."],
    INVALID_AMOUNT: [400, "후원 금액은 1,000원부터 1,000,000원까지 입력해주세요."],
    INVALID_MESSAGE: [400, "후원 메시지는 1,000자 이내로 입력해주세요."],
    INVALID_INPUT: [400, "후원 신청 내용을 확인해주세요."],
    PROFILE_NOT_FOUND: [403, "프로필 정보를 확인할 수 없습니다."],
    EMAIL_UNVERIFIED: [403, "로그인 이메일을 확인할 수 없습니다. 다시 로그인해주세요."],
  }
  const [status, error] = errors[code || ""] || [400, "후원 신청을 처리하지 못했습니다."]
  return sponsorshipResponse({ code, error }, status)
}
