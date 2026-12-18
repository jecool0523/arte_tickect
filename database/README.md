# ARTE DB 구조 및 변경 관리

현재 안내 기준: 2026-10-08. Supabase 프로젝트 `kwkhydnvbxvcfvhksxna`의 기존 예약·리뷰·계정·티켓 ID를 보존합니다. 공연별 예약 테이블 통합이나 새 환경 초기화는 별도 작업입니다.

## 파일의 역할

- [현재 구조 설명](../docs/database-structure.md): 기본 구조 및 10월 8일 추가 기능.
- [구조 스냅샷](schema.snapshot.json), [이력 스냅샷](migrations.snapshot.json): **2026-10-07 동결 자료**. 데이터 행은 없으며 이후 변경이나 최신 전체 스키마를 나타내지 않습니다.
- [기본 구조 정리 SQL](changes/schema-organization.sql): 원격 `20261007063616 / organize_database_structure`로 적용된 변경의 검토 소스.
- [생성 타입](../types/database.generated.ts): Supabase public/GraphQL 스키마 타입. private 내부 테이블은 기능별 검토 SQL에서 확인합니다.
- [앱 타입](../types/supabase.ts): 생성 타입을 재사용하고 RPC JSON 응답 계약을 보완합니다.

## 2026-10-08 추가 적용 이력

| 원격 버전 / 이름 | 검토용 소스 | 기능 안내 |
| --- | --- | --- |
| `20261008023305 / add_arte_member_admin_approval` | [arte-member-approval.sql](changes/arte-member-approval.sql) | [부원 승인](../docs/arte-member-approval.md) |
| `20261008023652 / index_arte_member_request_reviewer` | [arte-member-approval-reviewer-index.sql](changes/arte-member-approval-reviewer-index.sql) | 승인 검토자 FK 인덱스 |
| `20261008025056 / owned_reservation_cancellation` | [owned-reservation-cancellation.sql](changes/owned-reservation-cancellation.sql) | [취소·재예매](../docs/owned-reservation-actions.md) |
| `20261008025133 / normalize_owned_cancellation_booking_ids` | [owned-reservation-cancellation-id-types.sql](changes/owned-reservation-cancellation-id-types.sql) | legacy integer / bigint ID 처리 보완 |
| `20261008031400 / member_presale_two_tickets` | [member-presale-two-tickets.sql](changes/member-presale-two-tickets.sql) | [부원 선예매 2장](../docs/member-presale-two-tickets.md) |
| `20261008033907 / profile_admin_inquiries` | [profile-admin-inquiries.sql](changes/profile-admin-inquiries.sql) | [관리자 문의](../docs/profile-admin-inquiries.md) |

이 표는 당시 적용 결과를 문서화한 것이며 실행기가 아닙니다. 실제 환경의 적용 여부는 원격 `supabase_migrations.schema_migrations`에서 확인합니다.

## 2026-12-03 적용 이력

| 원격 버전 / 이름 | 검토용 소스 | 내용 |
| --- | --- | --- |
| `20261203023739 / admin_review_deletion` | [admin-review-deletion.sql](changes/admin-review-deletion.sql) | service_role 전용 `admin_delete_review(p_admin_id, p_review_id)`. DB가 현재 `is_admin`을 행 잠금으로 재확인 |
| `20261203023758 / archive_retired_tables_and_unified_reservations` | [archive-retired-tables-and-unified-reservations.sql](changes/archive-retired-tables-and-unified-reservations.sql) | `bookings`(0건)·`seat_status`(28건)·`"review-images"`(0건)·`presale_access_keys`(34건)와 코드 방식 RPC·트리거 함수를 `archive` 스키마로 이동(행 삭제 없음, API 역할 접근 차단). 읽기 전용 통합 뷰 `public.all_reservations`(security_invoker, anon 불가) 추가 |
| `20261203023814 / disable_graphql` | [disable-graphql.sql](changes/disable-graphql.sql) | 앱이 쓰지 않는 `pg_graphql` 확장 제거 → GraphQL 노출 경고 해소 |

| `20261203030317 / storage_review_media_hardening` | [storage-review-media-hardening.sql](changes/storage-review-media-hardening.sql) | `review-images` 버킷의 공개 업로드/목록 정책 제거(업로드는 서버 `/api/reviews/media`만), 버킷 10MB·이미지/영상 MIME 제한. 공개 URL 조회는 유지 |
| `20261203030404 / retire_unused_functions_and_admin_count` | [retire-unused-functions-and-admin-count.sql](changes/retire-unused-functions-and-admin-count.sql) | 미사용 `update_profile`(SECURITY DEFINER)·비밀번호 리뷰 RPC 2개를 `archive`로 이동, 트리거 함수 `search_path` 고정, 관리자 사용자 목록 예매 수에 이전 티켓 포함 |
| `20261203031207 / archive_email_status_rpc` | [archive-email-status-rpc.sql](changes/archive-email-status-rpc.sql) | 이메일 가입 비활성화에 따라 `get_user_email_status` 보관 |
| `20261203031407 / booking_index_cleanup` | [booking-index-cleanup.sql](changes/booking-index-cleanup.sql) | 예약 테이블의 스캔 0회 단일 열 인덱스 13개 제거, 이전 예약 연결용 부분 인덱스 4개 추가 |

적용 후 [검사 SQL](tests/admin-review-deletion-and-archive.sql)과 예매·중복 좌석 거부·취소·연결·XP·관리자 목록 흐름을 롤백 트랜잭션으로 실행해 통과했습니다(통합 뷰 522행 = 네 예약 출처 합계, 임의 로그인 사용자는 0행, anon 접근 거부). 리뷰 8건·예약 522건은 변경되지 않았습니다. `types/database.generated.ts`를 재생성했습니다.

Auth 설정: Google·카카오 OAuth만 사용합니다. 카카오는 이메일 동의가 선택이어도 가입되도록 `email_optional`을 켰습니다. Redirect URLs에 운영 Sites·Vercel 도메인 3개와 로컬 테스트용 `http://localhost:3000/auth/callback`을 등록했고 Site URL은 로컬 테스트용 기본값으로 유지합니다. 유출 비밀번호 보호(HIBP)는 Pro 플랜 전용이라 켤 수 없었습니다. 대신 앱이 쓰지 않는 **Email provider를 비활성화**했습니다(당시 비밀번호 사용자 0명, 계정 2개 모두 Google). 비밀번호 로그인 자체가 불가능하므로 이 경고는 실질적 위험이 없지만 Advisor 항목은 플랜 업그레이드 전까지 남을 수 있습니다. 공연별 예약 테이블의 단일 테이블 통합은 별도 작업입니다.

## 2026-12-15 추가 적용 이력

- `20261215020052 / jekyll_and_hyde_catalog` ([검토 SQL](changes/jekyll-and-hyde-catalog.sql)): 지킬 앤 하이드를 `public.performance_settings`에 등록했습니다. 관리자 공연 정보 저장 RPC를 그대로 사용하며, 이 공연에는 예매 기간이 없습니다. 기존 세 공연의 예매 기간과 외래 키 보호는 유지합니다.

## 2026-12-16 추가 적용 이력

- `20261216010900 / jekyll_and_hyde_booking_period` ([검토 SQL](changes/jekyll-and-hyde-booking-period.sql)): 일반 예매 일정 데이터만 등록했습니다(한국 시간 12월 18일 18:00~12월 22일 23:59). 기간 행 수는 3건에서 4건으로 증가했습니다. 예매 백엔드와 좌석 설정은 추가하지 않았습니다.

- `20261216011521 / jekyll_and_hyde_cast` ([검토 SQL](changes/jekyll-and-hyde-cast.sql)): 공연 정보와 분리된 `cast_members`에 배역·배우 12쌍을 순서대로 등록했습니다. 기존 공연 정보 저장 RPC는 이 목록을 덮어쓰지 않습니다.

- `20261216013633 / jekyll_and_hyde_complete_cast` ([검토 SQL](changes/jekyll-and-hyde-complete-cast.sql)): 나머지 배역 네 쌍과 소개를 추가해 총 16쌍을 확인했습니다.

- `20261216014944 / jekyll_and_hyde_booking` ([검토 SQL](changes/jekyll-and-hyde-booking.sql)): 기존 좌석 배치를 재사용하되 독립된 예약 테이블과 재고를 연결했습니다. 적용 직후 기존 통합 예약 522건, 신규 예약 0건, 소유자 RLS와 기존 기간 연결을 확인했습니다. 실제 예매 UI에는 앱 배포가 필요합니다.

- `20261216015711 / jekyll_and_hyde_cast_intros` ([검토 SQL](changes/jekyll-and-hyde-cast-intros.sql)): 9개 소개를 정리하고 김승현의 배역을 존 알터 보도국장으로 수정했습니다. 등록 인원은 16명으로 유지했습니다.

- `20261216015935 / jekyll_and_hyde_narrator_intro` ([검토 SQL](changes/jekyll-and-hyde-narrator-intro.sql)): 이야기꾼(조경윤)의 소개를 `???`로 표시합니다.

- `20261216024500 / jekyll_and_hyde_utterson_intro` ([검토 SQL](changes/jekyll-and-hyde-utterson-intro.sql)): 어터슨(장현중)의 소개를 추가했습니다. 16명 순서는 유지했습니다.

- `20261216024504 / arte_presale_three_tickets` ([검토 SQL](changes/arte-presale-three-tickets.sql)): 승인된 부원의 공연별 선예매 한도를 3장으로 변경하고 제시원 계정(`9fa10589-2a38-43bb-99d6-9b3d59dfe247`)은 제한 없이 허용하도록 `private.arte_presale_allowance`를 교체했습니다. 이후 `arte_member_unlimited_presale`로 부원 선예매 제한을 없앴습니다.

- `20261216024508 / grant_jeseewon_presale` ([검토 SQL](changes/grant-jeseewon-presale.sql)): 제시원 계정 프로필에 `is_presale_user=true`를 부여했습니다.

- `20261216025737 / arte_membership_prefixed_name_match` ([검토 SQL](changes/arte-membership-prefixed-name-match.sql)): 부원 명단 조회·신청·승인에서 프로필 이름 앞의 4자리 학번과 공백(`2323장현중`, `2205 김보경`)을 제거하고 비교하도록 `private.arte_normalize_member_name`과 관련 RPC 3개를 갱신했습니다.

- `20261216025741 / sync_arte_member_roster_cast_and_names` ([검토 SQL](changes/sync-arte-member-roster-cast-and-names.sql)): 현재 지킬 앤 하이드 배우 16명과 추가 6명이 모두 부원 후보 명단에 있는지 확인했습니다. 이미 22명 전원이 등록되어 있어 행 수는 그대로입니다.

- `20261216030513 / arte_referral_tables`, `20261216030517 / arte_referral_admin_rpcs`, `20261216030520 / arte_referral_redeem_rpcs` ([검토 SQL](changes/arte-referral-presale-signup.sql)): 관리자 추천인 링크 테이블·RPC를 추가했습니다. 추천인 링크로 새로 가입한 계정은 `is_presale_user=true`만 부여받고 관리자·아르떼 부원 승인 기록은 생기지 않습니다. [추천인 가입](../docs/referral-presale-signup.md).

- `20261216051523 / jekyll_and_hyde_age_rating` ([검토 SQL](changes/jekyll-and-hyde-age-rating.sql)): 지킬 앤 하이드 `ageRating`을 `12세 이상`으로, 안내 문구를 현재 예매 기간(12월 18일 18:00 ~ 12월 22일 23:59)으로 갱신했습니다.

- `20261216052933 / arte_member_unlimited_presale` ([검토 SQL](changes/arte-member-unlimited-presale.sql)): 승인된 아르떼 부원의 선예매 누적 수량 제한을 제거했습니다. 제시원 계정 예외는 유지합니다.

- `20261216055856 / jekyll_and_hyde_after_school_time` ([검토 SQL](changes/jekyll-and-hyde-after-school-time.sql)): 지킬 앤 하이드의 공연 시간(`time`)과 관람 시간(`runtime`)을 기존 공연과 같은 `방과후`로 설정했습니다.

- `20261216064932 / jekyll_and_hyde_storyteller_role` ([검토 SQL](changes/jekyll-and-hyde-storyteller-role.sql)): 조경윤 배우의 배역 이름을 `???`로, 배역 설명을 "마스크를 쓴 누군가. 한 흥미로운 이야기를 전해준다."로 수정했습니다.

- `20261216065040 / jekyll_and_hyde_kimhyunwoo_intro` ([검토 SQL](changes/jekyll-and-hyde-savage-intro.sql)): 김현우(새비지 경) 배우의 배역 설명을 "지킬을 방해하는 성 주드 병원의 귀족"으로 추가했습니다.

- `20261216065308 / arte_sponsorships` ([검토 SQL](changes/arte-sponsorships.sql)): 아르떼 공연 후원 신청·승인 테이블과 RPC를 추가했습니다. 관리자가 입금을 확인해 승인하면 공연 선예매 권한과 후원자 크레딧(승인 금액)이 지급됩니다.

- `20261216094414 / arte_member_referral_link_column`, `20261216094458 / arte_member_referral_redeem`, `20261216094501 / arte_member_signup_finalize` ([검토 SQL](changes/arte-member-signup-links.sql)): 가입 링크에 `link_type`(`presale`/`member`)을 추가하고, 부원 가입 링크로 새로 가입한 계정이 프로필에 명단과 같은 이름·학번을 입력하면 관리자 승인 없이 부원(공연 관리·선예매 무제한)으로 자동 승인되도록 `finalize_arte_member_signup`을 추가했습니다. 기존 선예매 추천 링크 동작은 유지합니다. [추천인·부원 가입 링크](../docs/referral-presale-signup.md).

- `20261216124929 / jekyll_and_hyde_fin_cast_order` ([검토 SQL](changes/jekyll-and-hyde-fin-and-cast-order.sql)): 정세훈 배우의 배역을 `핀`으로, 소개를 "귀족의 품위? 벗겨 보면 가면이지."로 수정하고 김승현 배우를 곽승현 배우 위로 이동했습니다. 캐스트 16명 순서는 유지합니다.

- `20261216125930 / jekyll_and_hyde_archibald_intro` ([검토 SQL](changes/jekyll-and-hyde-archibald-intro.sql)): 김청휘(아치발드 경) 배우의 배역 소개를 "허영심과 과시욕에 사로잡힌 경박한 귀족."으로 추가했습니다.

- `20261216140654 / multi_grade_seat_bookings` ([검토 SQL](changes/multi-grade-seat-bookings.sql)): `book_musical_seats`가 한 예매에서 여러 좌석 등급(VIP·R석·S석)을 받아 각 좌석 ID로 등급을 검증하고 `seat_grade`에 정렬된 요약(`VIP,R석,S석`)을 저장하도록 교체했습니다.

- `20261216144336 / redeem_invite_code_existing_accounts` ([검토 SQL](changes/redeem-invite-code-existing-accounts.sql)): `redeem_arte_referral`이 선예매 추천 링크를 이미 가입한 기존 계정에서도 초대 코드로 등록해 `is_presale_user=true`만 부여할 수 있게 확장했습니다. 부원 가입 링크는 새 계정 전용으로 유지하고, 이미 선예매 권한이 있는 계정은 링크를 소모하지 않습니다.

- `20261218004624 / jekyll_and_hyde_cast_photos` ([검토 SQL](changes/jekyll-and-hyde-cast-photos.sql)): 지킬 앤 하이드 캐스트 9명(구민찬 지킬, 박근우 루산, 제시원 글로솝 장군, 정세훈 핀, 김청휘 아치발드 경, 심휘 비콘스필드 부인, 김현우 새비지 경, 김우찬 폴, 곽승현 로우저)의 `cast_members` 항목에 프로필 사진 `image` 경로를 추가했습니다. 사진 원본은 `public/jekyll-and-hyde/cast/<배우>.webp`, 160px 아바타는 `public/jekyll-and-hyde/cast/thumbs/<배우>.webp`이며 `lib/poster-thumbnail.ts`가 매핑합니다. 기존 항목·순서·소개는 유지합니다.

- `20261218010123 / jekyll_and_hyde_storyteller_intro_placeholder` ([검토 SQL](changes/jekyll-and-hyde-storyteller-intro-placeholder.sql)): 조경윤 배우의 `???` 배역 소개를 `???`로 바꿨습니다. 기존 16명 순서와 다른 항목·사진 경로는 유지합니다.
- `20261218050732 / jekyll_and_hyde_remove_cast_photos` ([검토 SQL](changes/jekyll-and-hyde-remove-cast-photos.sql)): 지킬 앤 하이드 `cast_members` 16명에서 프로필 사진 `image` 키를 제거했습니다(제거 전 9명 보유 → 제거 후 0명). 배우·배역·소개·순서는 유지하며 제거 후 16명 모두 `image` 키가 없음을 마이그레이션에서 확인합니다. 사진 파일(`public/jekyll-and-hyde/cast/`)과 `lib/poster-thumbnail.ts` 매핑은 앱 배포에서 함께 제거합니다.

## 적용 원칙

스냅샷이나 `scripts/*.sql` 전체를 실행하지 않습니다. 과거 스크립트에는 초기화·예약 변경·선예매 코드 발급용 일회성 작업도 있습니다. `changes/*.sql`은 이미 적용된 SQL의 검토 소스이지 재실행용 설치 스크립트가 아닙니다.

변경은 새 migration으로 추가하고 적용된 SQL과 이력을 수정하지 않습니다. 로컬 Supabase migration이 필요하면 CLI `migration new`로 파일명을 생성하며 검토 SQL 이름을 migration 버전으로 사용하지 않습니다. DDL은 해당 프로젝트의 정상 migration 경로로 적용하고 변경 범위·권한·데이터 보존을 검토합니다.

이 폴더는 완전한 초기화/복원 패키지가 아닙니다. 동결 스냅샷에서 임의로 테이블·권한을 생성하지 않습니다. Auth·Storage 스키마는 Supabase가 관리합니다. `public."review-images"` 메타데이터 테이블과 Storage의 `review-images` 버킷은 별개입니다.

## 검사

로컬 회귀 명령은 [검증 가이드](../docs/testing.md)에 모았습니다. 원격 SQL 검사는 다음 파일을 각각 **전체 트랜잭션**으로 실행하며 실제 사용자 데이터로 검사하지 않습니다.

- [기본 구조](tests/structure.sql)
- [부원 승인](tests/arte-member-approval.sql)
- [취소·재예매](tests/owned-reservation-cancellation.sql)
- [선예매 수량](tests/member-presale-two-tickets.sql)
- [문의·답변](tests/profile-admin-inquiries.sql)
- [프로필 연결](../scripts/test-profile-onboarding.sql), [계정 선예매](../scripts/test-account-presale.sql), [기본 RPC 준비](../scripts/test-supabase-readiness.sql)

ROLLBACK을 제거하거나 중간 COMMIT하지 않습니다. 테스트 중 잠금/임시 기간 변경이 있으므로 공유 운영 환경에서는 실행 계획을 확인합니다. 트랜잭션 롤백 후에도 sequence 번호 공백은 생길 수 있습니다.

검사/변경 전후 정확한 행 수, 소유권 RLS, 역할 플래그 직접 수정 차단, server-only RPC 권한, advisors를 확인합니다. 타입·문서·스냅샷에 사용자 행·비밀값을 넣지 않습니다. 정책 없음 INFO는 서버 전용 deny-by-default 설계와 구분해서 판단합니다.

## 복구

변경 종류에 맞는 후속 migration을 설계합니다. 10월 7일 제약/인덱스 정리를 되돌리는 경우와 10월 8일 기능을 되돌리는 경우는 다릅니다. 기능 테이블/열을 삭제해 문의·승인·예약 표식을 잃지 않도록 앱 호환성과 데이터를 먼저 검토합니다.

기본 구조 정리만 되돌린다면 추가 CHECK/FK/NOT NULL의 영향을 검토하고 기존 소유자 인덱스를 복구한 뒤 새 복합 인덱스를 제거합니다. 완전 중복 인덱스는 복구할 필요가 없습니다. 적용 이력 삭제·스키마 reset·과거 SQL 재실행은 하지 않습니다. 실제 데이터 복원이 필요하면 검증된 백업과 별도 복구 절차를 사용합니다.
