# 추천인 링크 선예매 전용 가입

2026-12-16 적용. 관리자가 발급한 추천인 링크로 새로 가입하는 계정은 아르떼 부원·관리자 권한 없이 **선예매 권한만** 있는 계정이 된다. 추천인 링크는 `/join/<token>` 경로로 공유한다.

## 사용자 흐름

1. 관리자가 `/admin`의 **추천인 링크** 탭에서 추천인 이름·메모와 선택적 최대 가입 인원을 입력해 링크를 만든다.
2. 링크를 받은 사람이 `/join/<token>`을 열면 추천인 이름과 안내가 표시되고 **Google로 계속하기** 버튼이 나온다.
3. OAuth 콜백에서 신규 계정의 프로필이 아직 완성되지 않은 경우에만 `redeem_arte_referral`이 실행된다. 트랜잭션 안에서 링크 활성 상태·만료(최대 인원)·계정 상태를 다시 확인하고 `profiles.is_presale_user=true`만 설정한다.
4. 가입자는 기존처럼 이름·학번·연락처를 저장한다. `is_admin`, `is_presale_user` 외의 권한이나 `private.arte_admin_requests` 승인 요청은 만들어지지 않는다.
5. 프로필이 이미 완성된 기존 계정, 관리자 계정, 이미 다른 링크로 혜택을 받은 계정은 추천 혜택을 받지 않는다.

추천인 링크 계정은 아르떼 부원이 아니므로 기존 수동 선예매 권한과 같이 예약당 최대 10석 제한을 따르며 공연별 누적 한도는 적용되지 않는다. 이후 아르떼 부원 권한을 별도로 승인받아도 누적 수량 제한은 없다.

## 관리자 화면

- `/admin` → **추천인 링크** 탭에서 추천인 이름/메모, 최대 가입 인원(비워두면 제한 없음)을 입력해 새 링크를 만든다.
- 목록에는 링크 URL, 가입 인원/최대 인원, 활성 상태, 생성 시각이 표시된다. **복사**로 링크를 공유하고 **비활성화**로 즉시 사용을 막을 수 있다.
- 최대 가입 인원에 도달한 링크는 자동으로 비활성화되고 **마감**으로 표시되며 다시 활성화할 수 없다. 새 링크를 만들어야 한다.

## 저장 구조와 권한

- `private.arte_referral_links`: 링크 ID, 64자리 hex 토큰, 추천인 메모, 생성자, 생성 시각, 최대 가입 인원, 사용 횟수, 활성 여부.
- `private.arte_referral_signups`: 링크·가입 계정 1건(계정당 1회)과 처리 시각.
- 두 테이블 모두 RLS 기본 거부, `anon`/`authenticated` 권한 제거, `service_role`만 접근한다.
- 공개 RPC 5개(`create_arte_referral_link`, `list_arte_referral_links`, `set_arte_referral_link_active`, `get_arte_referral_link_info`, `redeem_arte_referral`)는 `SECURITY INVOKER`, 빈 `search_path`, `service_role` 전용이다. 관리자 RPC는 호출자 프로필의 현재 `is_admin`을 다시 확인한다.
- API: `GET/POST /api/admin/referral-links`, `PATCH /api/admin/referral-links/[linkId]`. 세션 검증 → 관리자 확인 → 교차 사이트 차단 → 엄격한 입력 검증 → 사용자별 요청 제한 순서이며 응답은 `private, no-store`다.
- OAuth 콜백은 `ref` 파라미터가 64자리 hex 형식이고 프로필이 미완성일 때만 추천 RPC를 호출한다. 실패해도 로그인 흐름은 막지 않는다.

## 적용·검증

원격 migration `20261216030513 / arte_referral_tables`, `20261216030517 / arte_referral_admin_rpcs`, `20261216030520 / arte_referral_redeem_rpcs`로 적용했으며 검토 SQL은 `database/changes/arte-referral-presale-signup.sql`이다. 실서버 롤백 트랜잭션에서 링크 생성·조회, 신규 미완성 계정에 선예매 권한만 부여(관리자·부원 요청 없음), 완성 계정 거부, 최대 인원 마감 및 재활성화 차단, 브라우저 역할 권한 차단을 확인했다. 로컬 검사는 `node scripts/test-referral-links.mjs`와 `node scripts/test-profile-navigation.mjs`다.
