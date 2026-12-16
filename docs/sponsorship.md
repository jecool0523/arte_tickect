# 아르떼 공연 후원

홈 기능 카드의 **아르떼 공연 후원** 창에서 후원 금액(1,000원~1,000,000원)과 메시지를 입력하면 후원 신청이 접수되고 자동 송금 링크를 안내한다. 실제 후원금은 **카카오뱅크 3333383376277 (예금주 제시원)** 계좌로 송금한다. 모바일에서는 금액이 미리 입력되는 토스 앱 송금 링크(`supertoss://send?bank=카카오뱅크&accountNo=3333383376277&amount=...`)를 열 수 있고, PC에서는 계좌번호를 복사해 송금한다.

## 처리 흐름

1. 로그인한 사용자가 금액과 메시지를 입력하면 `public.submit_arte_sponsorship`이 `private.arte_sponsorships`에 `pending` 신청을 만든다. 같은 사용자의 대기 중 신청이 있으면 금액·메시지를 갱신한다.
2. 운영진은 관리자 대시보드의 **후원 승인** 탭에서 실제 입금을 확인한 뒤 체크박스를 선택하고 승인한다.
3. `public.review_arte_sponsorship`이 승인하면 신청을 `approved`로 바꾸고 `profiles.is_presale_user=true`를 부여한다.
4. 프로필에는 승인된 후원 금액의 합계가 **후원자 크레딧**으로 표시된다. 대기 중인 신청이 있으면 확인 대기 안내를 보여준다.

## 보안·권한

- `private.arte_sponsorships`는 RLS 기본 거부이며 `anon`/`authenticated` 권한을 모두 회수하고 `service_role`만 SELECT/INSERT/UPDATE 할 수 있다.
- 조회·신청·승인 RPC는 `SECURITY INVOKER`, `set search_path=''`이며 `service_role`에만 실행 권한을 부여한다.
- 승인·목록 RPC는 호출자가 현재 관리자인지 DB에서 다시 확인한다. 자신의 후원 신청은 직접 승인할 수 없다.
- 후원 신청 API는 로그인 세션의 검증된 사용자 ID만 사용하고, Origin/`Sec-Fetch-Site` 검사와 rate limit을 적용하며 `private, no-store` 응답을 반환한다.

## 적용·검증

- 원격 migration `20261216065308 / arte_sponsorships` ([검토 SQL](../database/changes/arte-sponsorships.sql)).
- `scripts/test-sponsorship.mjs`에서 API 인증·Origin·입력 검증·rate limit·승인 RPC·송금 링크·권한 회수를 확인한다.
