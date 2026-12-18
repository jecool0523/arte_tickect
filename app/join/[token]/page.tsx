import type { Metadata } from "next"
import Link from "next/link"
import AccountPageShell from "@/components/auth/account-page-shell"
import OAuthLoginButton from "@/components/auth/oauth-login-button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { createServerClient } from "@/lib/server/supabase-admin"
import ApplyInviteButton from "@/components/auth/apply-invite-button"

export const metadata: Metadata = { title: "가입 링크", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

const failureMessages: Record<string, string> = {
  INVALID_LINK: "존재하지 않는 추천인 링크입니다.",
  INACTIVE: "비활성화된 추천인 링크입니다.",
  EXHAUSTED: "추천인 링크의 최대 가입 인원에 도달했습니다.",
}

export default async function JoinPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const auth = await createAuthServerClient()
  // Independent reads: the referral link info and the viewer session.
  const [{ data, error }, { data: { user: viewer } }] = await Promise.all([
    createServerClient().rpc("get_arte_referral_link_info", { p_token: token }),
    auth.auth.getUser(),
  ])
  const loggedIn = Boolean(viewer)
  const valid = !error && data?.valid === true
  const isMemberLink = valid && data?.kind === "member"
  const message = error ? "가입 링크를 확인하지 못했습니다. 잠시 후 다시 시도해주세요." : failureMessages[data?.code ?? "INVALID_LINK"]

  return (
    <AccountPageShell title={isMemberLink ? "아르떼 부원 가입" : "추천인 링크 가입"}>
      <Card className="mx-auto mt-6 max-w-md border-gray-200 bg-white shadow-sm sm:mt-10">
        <CardHeader className="items-center pb-4 text-center">
          <CardTitle className="text-lg">{valid ? (isMemberLink ? "아르떼 부원 가입" : "추천인 링크로 가입") : "가입 링크"}</CardTitle>
          <p className="pt-1 text-base leading-6 text-gray-600">
            {valid ? (isMemberLink ? `${data?.label ?? ""}님의 초대로 부원으로 가입합니다.` : `${data?.label ?? ""}님의 추천으로 가입합니다.`) : message}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {valid ? (
            loggedIn && isMemberLink ? (
              <div className="space-y-3">
                <p className="text-sm leading-6 text-gray-600">이미 로그인한 계정에는 부원 가입 링크를 적용할 수 없습니다. 부원 가입 링크는 새 Google 계정으로 가입할 때만 사용할 수 있어요.</p>
                <p className="text-sm leading-6 text-gray-500">기존 계정은 프로필에서 부원 승인을 요청해주세요.</p>
                <Button asChild className="h-11 w-full bg-purple-600 text-white hover:bg-purple-700">
                  <Link href="/profile" data-nav-trigger="">프로필로 이동</Link>
                </Button>
              </div>
            ) : loggedIn ? (
              <>
                <p className="text-sm leading-6 text-gray-600">
                  초대 코드를 등록하면 지금 로그인한 계정이 <strong>선예매 권한만</strong> 있는 계정으로 전환됩니다. 부원·관리자 권한은 부여되지 않습니다.
                </p>
                <p className="text-sm leading-6 text-gray-500">이미 초대 코드를 등록한 계정에는 다시 적용되지 않습니다.</p>
                <ApplyInviteButton token={token} />
              </>
            ) : (
              <>
                {isMemberLink ? (
                  <p className="text-sm leading-6 text-gray-600">
                    Google 계정으로 새로 가입하고 프로필에 <strong>부원 명단과 같은 이름·학번</strong>을 입력하면 관리자 승인 없이 <strong>아르떼 부원으로 바로 승인</strong>됩니다. 부원 승인과 함께 공연 관리 권한과 선예매 무제한 권한이 부여됩니다.
                  </p>
                ) : (
                  <p className="text-sm leading-6 text-gray-600">
                    Google 계정으로 새로 가입하면 <strong>선예매 권한만</strong> 있는 계정이 만들어집니다. 이미 가입한 계정도 로그인 후 <strong>초대 코드를 등록</strong>하면 선예매 권한 계정으로 전환할 수 있습니다.
                  </p>
                )}
                <p className="text-sm leading-6 text-gray-500">이미 가입한 계정에는 {isMemberLink ? "부원 자동 승인" : "새 계정 전용 추천 혜택"}이 적용되지 않습니다.</p>
                <OAuthLoginButton next="/profile" referralToken={token} />
              </>
            )
          ) : (
            <Button asChild className="h-11 w-full bg-purple-600 text-white hover:bg-purple-700">
              <Link href="/" data-nav-trigger="">홈으로 돌아가기</Link>
            </Button>
          )}
        </CardContent>
      </Card>
    </AccountPageShell>
  )
}
