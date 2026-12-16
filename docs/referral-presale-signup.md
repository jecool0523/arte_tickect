# 추천인 링크 · 초대 코드 · 부원 가입 링크

2026-12-16 적용. 관리자가 발급한 가입 링크는 두 종류다. **선예매 추천 링크**로 새로 가입하는 계정이나 기존 계정에서 초대 코드를 등록하는 계정은 아르떼 부원·관리자 권한 없이 **선예매 권한만** 있는 계정이 된다. **부원 가입 링크**로 새로 가입한 계정은 프로필에 기존 부원 명단과 같은 이름·학번을 입력하면 관리자 승인 없이 **아르떼 부원으로 바로 승인**된다(부원 가입 링크는 새 계정 전용). 두 링크 모두 `/join/<token>` 경로로 공유한다.

## 새 계정 가입 흐름

1. 관리자가 `/admin`의 **추천인 링크** 탭에서 가입 유형(선예매 추천 링크 / 부원 가입 링크), 이름·메모와 선택적 최대 가입 인원을 입력해 링크를 만든다.
2. 링크를 받은 사람이 `/join/<token>`을 열면 링크 종류·이름·안내가 표시되고 **Google로 계속하기** 버튼이 나온다.
3. OAuth 콜백에서 `redeem_arte_referral`이 실행된다. 트랜잭션 안에서 링크 활성 상태·만료(최대 인원)·계정 상태를 다시 확인하고 가입 기록을 남긴다.
   - 선예매 추천 링크: `profiles.is_presale_user=true`만 설정한다. 부원·관리자 권한과 승인 요청은 만들지 않는다.
   - 부원 가입 링크: 아직 권한을 주지 않는다. 프로필 완성 후 자동 승인을 위해 가입 기록만 남긴다.
4. 가입자가 이름·학번·연락처를 저장하면 `/api/profile`이 `finalize_arte_member_signup`을 호출한다.
   - 부원 가입 링크 가입자이고, confirmed 이메일이 있고, `private.arte_normalize_member_name(display_name)`과 학번이 부원 명단과 일치하며, 같은 명단 부원이 다른 계정으로 이미 승인되지 않았으면 `private.arte_admin_requests`를 `approved`로 만들고 `profiles.is_admin=true`, `is_presale_user=true`로 설정한다. `reviewed_by`에는 링크 생성자를 기록한다.
   - 명단과 일치하지 않거나 이미 승인된 부원이면 자동 승인하지 않는다. 프로필 저장 자체는 정상 완료된다.
5. 프로필이 이미 완성된 기존 계정도 선예매 추천 링크를 초대 코드로 등록할 수 있다. 관리자 계정, 이미 선예매 권한이 있는 계정, 이미 다른 초대 코드를 사용한 계정에는 적용되지 않는다.

## 기존 계정 초대 코드 등록

- **프로필 → 초대 코드 등록** 카드에서 받은 초대 코드(또는 `/join/<token>` 링크 전체)를 붙여넣고 **초대 코드 등록하기**를 누른다. 관리자·이미 선예매 권한 계정에는 이 카드가 표시되지 않는다.
- 이미 로그인한 상태로 `/join/<token>`을 열면 **이 계정에 초대 코드 등록하기** 버튼이 표시된다. 부원 가입 링크는 기존 계정에서 사용할 수 없다는 안내가 표시된다.
- 로그아웃 상태에서 `/join/<token>`의 Google 로그인을 사용하면 새 계정과 기존 계정 모두 콜백에서 초대 코드가 처리된다.
- API `POST /api/profile/referral`은 세션 검증 → Origin·`Sec-Fetch-Site` 검사 → 엄격한 토큰 형식 검증(32~128자리 hex, 소문자 정규화) → 사용자별 rate limit(5분 10회) → `redeem_arte_referral` 순서다. 응답은 `private, no-store`다.
- 기존 계정은 링크 종류가 `member`면 `NEW_ACCOUNT_ONLY`, 이미 선예매 권한이 있으면 `ALREADY_PRESALE`(링크 사용 횟수 미증가), 다른 초대 코드를 이미 등록했으면 `ALREADY_REDEEMED`, 같은 코드를 다시 등록하면 `alreadyRedeemed` 성공으로 응답한다. 권한은 초대 코드 최초 등록 시 한 번만 부여되며 철회 후 같은 코드로 복구되지 않는다.

선예매 추천 링크 계정은 아르떼 부원이 아니므로 예약당 최대 10석 제한을 따르며 공연별 누적 한도는 적용되지 않는다. 부원 가입 링크로 승인된 계정은 일반 부원과 같이 선예매 누적 수량 제한이 없다.

## 관리자 화면

- `/admin` → **추천인 링크** 탭에서 **가입 유형**을 선택하고 이름/메모, 최대 가입 인원(비워두면 제한 없음)을 입력해 새 링크를 만든다.
- 부원 가입 링크는 부원 명단에 있는 새 계정만 자동 승인된다. 링크 자체가 부원 승인 수단이므로 신뢰할 수 있는 부원에게만 공유하고, 유출 시 즉시 비활성화한다. 부원 승인은 공연 관리 권한을 포함한다.
- 목록에는 링크 종류 배지(추천인/부원 가입), URL, 가입 인원/최대 인원, 활성 상태, 생성 시각이 표시된다. **복사**로 링크를 공유하고 **비활성화**로 즉시 사용을 막을 수 있다.
- 최대 가입 인원에 도달한 링크는 자동으로 비활성화되고 **마감**으로 표시되며 다시 활성화할 수 없다. 새 링크를 만들어야 한다.

## 저장 구조와 권한

- `private.arte_referral_links`: 링크 ID, 64자리 hex 토큰, 추천인 메모, 생성자, 생성 시각, 최대 가입 인원, 사용 횟수, 활성 여부, `link_type`(`presale`/`member`).
- `private.arte_referral_signups`: 링크·가입 계정 1건(계정당 1회)과 처리 시각.
- 두 테이블 모두 RLS 기본 거부, `anon`/`authenticated` 권한 제거, `service_role`만 접근한다.
- 공개 RPC 6개(`create_arte_referral_link`, `list_arte_referral_links`, `set_arte_referral_link_active`, `get_arte_referral_link_info`, `redeem_arte_referral`, `finalize_arte_member_signup`)는 `SECURITY INVOKER`, 빈 `search_path`, `service_role` 전용이다. 관리자 RPC는 호출자 프로필의 현재 `is_admin`을 다시 확인한다. 자동 승인 RPC는 계정·명단 행을 잠그고 중복 부원 승인을 막는다.
- API: `GET/POST /api/admin/referral-links`, `PATCH /api/admin/referral-links/[linkId]`. 세션 검증 → 관리자 확인 → 교차 사이트 차단 → 엄격한 입력 검증 → 사용자별 요청 제한 순서이며 응답은 `private, no-store`다.
- OAuth 콜백은 `ref` 파라미터가 64자리 hex 형식이고 프로필이 미완성일 때만 추천 RPC를 호출한다. 실패해도 로그인 흐름은 막지 않는다.

## 적용·검증

원격 migration `20261216030513 / arte_referral_tables`, `20261216030517 / arte_referral_admin_rpcs`, `20261216030520 / arte_referral_redeem_rpcs`, `20261216094414 / arte_member_referral_link_column`, `20261216094458 / arte_member_referral_redeem`, `20261216094501 / arte_member_signup_finalize`, `20261216144336 / redeem_invite_code_existing_accounts`로 적용했으며 검토 SQL은 `database/changes/arte-referral-presale-signup.sql`, `database/changes/arte-member-signup-links.sql`, `database/changes/redeem-invite-code-existing-accounts.sql`이다. 실서버 롤백 트랜잭션에서 부원 가입 링크 생성·자동 승인(관리자·선예매 권한 부여), 선예매 추천 링크 권한만 부여, 기존 계정 초대 코드 등록·member 링크 거부·이미 선예매 계정 링크 미소모, 중복 부원 승인 차단, 완성 계정 거부, 최대 인원 마감 및 재활성화 차단, 브라우저 역할 권한 차단을 확인했다. 로컬 검사는 `node scripts/test-referral-links.mjs`, `node scripts/test-profile-navigation.mjs`, `node scripts/test-profile-api.mjs`, `node scripts/test-invite-code.mjs`다.
