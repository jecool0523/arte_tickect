# 프로필 등록과 이전 예약 동기화

Sites의 기존 소유자 전용 사이트에 적용하며 Google 로그인을 그대로 사용한다. 학교 이메일 도메인 제한은 없다.

- 프로필 탭은 항상 `/profile`을 연다. 미로그인 상태에는 기존 Google 로그인 UI, 미등록 계정에는 아이디·이름·학번·연락처 입력, 완료 계정에는 내 정보·티켓을 표시한다. 예매 중 미등록 계정은 `/profile/setup?next=...`에서 등록 후 원래 예매 화면으로 돌아간다. 기존 로그인 사용자도 네 필드 등록이 필요하다.
- 아이디 기본값은 이메일 local part이다. 영문·숫자만 허용하므로 점·더하기 등은 기본값에서 제외한다. 1~30자, 대소문자 구분 없는 중복 검사를 한다. 로그인 방식 자체는 Google OAuth이다.
- 연락처는 구분 기호를 제거하여 저장하며 숫자 9~15자리와 국제번호 `+`를 허용한다. 전화번호 인증을 의미하지 않는다.
- 입력한 이름·학번을 양끝 공백 제거 후 정확히 대조한다. 이메일/Google 이름을 본인 인증 근거로 사용하지 않는다.
- `dead_poets_society_bookings`, `rent_bookings`, `toctoc_bookings`, `arte_musical_tickets`의 `user_id IS NULL`인 일치 예약만 연결한다. 기존 소유 계정은 바꾸지 않는다. 제목을 특정할 수 없는 마지막 테이블은 ‘아르떼 이전 공연’으로 표시한다.
- 완료 저장, 로그인 callback, 프로필 조회에서 연결을 재확인한다. 프로필 행 잠금과 고유 인덱스로 동시 저장을 직렬화한다. 이미 연결된 예약이 있는 완료 프로필의 이름·학번 변경은 제한하고 아이디·연락처 변경은 허용한다. 최초 정보 등록은 기존 소유 예약이 있어도 허용한다.
- 좌석·예매 상태·예매일은 유지한다. 연결 UPDATE에 기존 updated_at 트리거가 적용된다. 탈퇴 정리는 레거시 테이블까지 익명화한다.
- 브라우저에는 본인 프로필·티켓만 SELECT 허용한다. 저장/연결 RPC는 service_role 전용이며 API에서 검증된 로그인 UID만 전달한다. 미등록 사용자의 신규 예매 API는 403이다.

## 본인 확인 한계

완료 프로필에서는 [부원 승인 요청](arte-member-approval.md), [본인 예약 취소·재예매](owned-reservation-actions.md), 팬 경험치 및 최초 기능 안내를 제공한다. 프로필 하단의 [관리자 문의](profile-admin-inquiries.md)는 로그인만 하면 정보 등록 전에도 이용할 수 있다. 승인된 부원의 선예매는 이용 [수량 제한이 없다](member-presale-two-tickets.md).

이 방식은 사용자가 입력한 이름·학번을 신뢰하는 낮은 보증 수준의 연결이다. 두 값을 아는 다른 사람이 먼저 등록하면 잘못 연결될 수 있다. 소유 계정 보호, 중복 학번 방지, 연결 후 이름·학번 변경 제한은 이 위험을 없애는 본인 인증 수단이 아니다. 정확한 본인 확인이 필요하면 운영자 확인이나 별도 증빙 절차를 추가해야 한다.

## 원격 DB 변경 이력

Supabase 연결 도구로 다음 마이그레이션을 적용했다. 로컬 임의 타임스탬프 마이그레이션 파일은 만들지 않았으며 원격 history가 기준이다.

1. `profile_onboarding_and_legacy_booking_sync`: profiles 필드/검증/아이디 고유 인덱스/완료 신원 고유 인덱스, 서버 전용 저장 및 연결 RPC, Auth metadata가 수동 입력 이름을 덮어쓰지 않는 트리거.
2. `profile_legacy_booking_account_cleanup`: 탈퇴 시 레거시 티켓도 익명화.
3. `profile_first_setup_existing_ticket_identity`: 이미 예약한 기존 계정도 최초 정보 등록 가능.

기존 `profiles_student_id_unique` 인덱스와 기존 RLS는 보존했다. 서로 다른 계정에서 같은 학번을 사용할 수 없는 기존 제한도 유지된다.

검증: `scripts/test-profile-onboarding.sql`의 임시 사용자/예약 트랜잭션은 항상 ROLLBACK한다. 실제 예약은 일괄 연결하지 않았다. 사용자 동작 시에만 연결된다. `scripts/test-profile-inputs.mjs`는 기본값·필수 입력·연락처 정규화·안전한 다음 경로를 검증한다.

Supabase advisors에서 기존 GraphQL 테이블 노출 경고와 유출 비밀번호 보호 비활성화 경고가 남아 있다. 이번 필드는 profiles의 본인 전용 SELECT RLS 적용 대상이며 다른 이용자의 연락처는 노출되지 않는다. [GraphQL 권한 점검](https://supabase.com/docs/guides/database/database-linter?lint=0027_pg_graphql_authenticated_table_exposed), [유출 비밀번호 보호 설정](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

실제 Google 계정의 최종 로그인 성공 여부는 사용자 로그인이 필요하다. Supabase Auth Redirect URLs에는 `https://dimi-arte-ticket.gpt-class2-4.chatgpt.site/auth/callback`이 허용되어야 한다.

## 프로필 탭 이동 수정

링크 주소는 `/profile`로 정확했지만 `requireAuthUser`가 미로그인 사용자는 `/login`, 미등록 사용자는 `/profile/setup`으로 다시 보내는 원인이 있었다. 실제 미로그인 요청에서 307 및 `/login?next=%2Fprofile`을 재현했다. 프로필은 상태별 화면을 직접 렌더링하며, `getUser()`로 확인된 사용자만 본인 프로필·티켓을 조회한다. 미등록 계정의 예약 연결은 정보 저장 후 실행하고 예매 화면/API의 등록 검사는 그대로 유지한다.

프로필 링크의 사전 읽기를 꺼서 로그인 전 리다이렉트가 캐시에 남지 않도록 했다. 로딩/재시도 화면도 기존 프레임을 사용한다. 로그인과 Google callback이 프로필로 돌아갈 때는 별도 등록 화면으로 이동시키지 않는다. `scripts/test-profile-navigation.mjs`로 세 사용자 상태와 예매 복귀를 확인한다.

사용자 요청에 따라 이메일·비밀번호 기능의 실험 변경은 모두 되돌렸다. Google 로그인만 유지하며 Supabase 인증 설정/SMTP에는 변경을 적용하지 않았다.

## 예약 내역과 본인 티켓

홈과 프로필의 ‘내 예약 내역 보기’는 `/profile/bookings`로 연결된다. 로그인 및 프로필 등록 후 기존 예약 연결을 재확인하고 본인 예약을 날짜순으로 표시한다. 완료(`confirmed`/`completed`)된 예약의 ‘내 티켓 확인하기’는 `/profile/bookings/[sourceId]/[bookingId]`로 이동한다. 취소/확인 중 예약은 내역에는 남지만 유효한 티켓으로 표시하지 않는다.

예약 목록과 상세 조회는 검증된 세션 클라이언트의 `user_id` 필터와 기존 소유자 전용 SELECT RLS를 함께 사용한다. 다른 계정의 예약 ID와 존재하지 않는 ID는 동일하게 찾을 수 없음으로 처리한다. 모든 프로필 하위 경로는 private/no-store이며 이 변경에는 DB 마이그레이션이나 인증 설정 변경이 없다.

티켓은 기존 보라색 UI와 좌석 정보·이미지 저장 기능을 재사용한다. 공개 공유 링크는 생성하지 않는다. 레거시 테이블에는 공연 정보가 없으므로 날짜·시간·장소를 추정하지 않고 좌석 배치도도 표시하지 않는다. `scripts/test-reservations.mjs`는 본인/다른 계정 조회, 경로 검증, 취소 상태, 로그인/정보 등록 분기 및 티켓 렌더링을 검사한다.
