import { type NextRequest } from "next/server"
import { z } from "zod"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import { enforceRateLimit } from "@/lib/server/rate-limit"
import { readJsonBody, RequestBodyError } from "@/lib/security/request"
import { invalidSponsorshipOrigin, sponsorshipFailure, sponsorshipResponse } from "@/lib/server/sponsorship-request"

export const dynamic = "force-dynamic"
export const revalidate = 0

const submitSchema = z.object({
  amount: z.number().int().min(1000).max(1000000),
  message: z.string().trim().max(1000).optional().default(""),
}).strict()

export async function POST(request: NextRequest) {
  try {
    const auth = await createAuthServerClient()
    const { data: { user }, error: authError } = await auth.auth.getUser()
    if (authError || !user) return sponsorshipResponse({ error: "로그인이 필요합니다." }, 401)
    if (invalidSponsorshipOrigin(request)) return sponsorshipResponse({ error: "Invalid origin." }, 403)
    if (request.nextUrl.search) return sponsorshipResponse({ error: "Query fields are not allowed." }, 400)
    const body = await readJsonBody(request, submitSchema, 8192)
    const client = createServerClient()
    const rate = await enforceRateLimit(client, request, { bucket: "arte-sponsorship-submit", limit: 5, windowSeconds: 300 }, user.id)
    if (rate.unavailable) return sponsorshipResponse({ error: "잠시 후 다시 시도해주세요." }, 503)
    if (!rate.allowed) return sponsorshipResponse({ error: "후원 신청이 너무 많습니다. 잠시 후 다시 시도해주세요." }, 429)
    const { data, error } = await client.rpc("submit_arte_sponsorship", {
      p_user_id: user.id, p_amount: body.amount, p_message: body.message || null,
    })
    if (error || !data) return sponsorshipResponse({ error: "후원 신청을 접수하지 못했습니다. 잠시 후 다시 시도해주세요." }, 503)
    if (!data.success) return sponsorshipFailure(data.code)
    return sponsorshipResponse({ success: true, sponsorship: data.sponsorship })
  } catch (error) {
    if (error instanceof RequestBodyError) return sponsorshipResponse({ error: error.message }, error.status)
    return sponsorshipResponse({ error: "후원 신청을 접수하지 못했습니다. 잠시 후 다시 시도해주세요." }, 503)
  }
}
