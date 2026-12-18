# ARTE 운영·유지보수 안내

기준일: 2026-10-08. 현재 구현 기준의 운영 절차입니다. 과거 작업 기록은 [문서 목차](docs/README.md)의 변경 이력에서 확인합니다.

## 작업 전

1. `git status --short --branch`로 기존 변경과 작업 브랜치를 확인합니다.
2. 환경을 구분합니다: Next 개발 서버는 3000, Sites 로컬 Worker는 8799, 운영은 Sites 도메인입니다.
3. DB 변경이라면 원격 migration 이력과 현재 카탈로그·권한을 확인합니다. [동결된 스냅샷](database/README.md)은 최신 전체 스키마나 복원 파일이 아닙니다.
4. 비밀키·세션 쿠키·예약·문의 내용은 로그나 커밋에 포함하지 않습니다.

## 일반 개발·검증

설정은 [README](README.md), 코드 위치는 [코드 온보딩](docs/code-onboarding.md), 검증 범위와 실행 명령은 [검증 가이드](docs/testing.md)를 기준으로 합니다. `.env.example`의 이름만 공유하며 실제 `.env.local`은 공유하지 않습니다.

Next 빌드와 타입 검사를 동시에 실행하지 않습니다. 회귀 스크립트의 성공은 실제 Google 로그인이나 운영 좌석 동시성 검사를 대신하지 않습니다. 현재 `pnpm lint`는 레거시 `next lint` 명령이므로 검증에는 직접 ESLint 또는 빌드 내 린트 검사를 사용합니다.

## 성능 기준 (2026-12-18)

- Vercel 함수 리전은 `vercel.json`의 `regions: ["icn1"]`(서울)로 고정합니다. Supabase DB(`ap-northeast-2`, 서울)와 같은 리전이어야 하며, 기본값 `iad1`(미국 동부)로 되돌리면 Supabase 왕복이 쿼리마다 약 200ms씩 늘어 예매·프로필·좌석 조회가 다시 느려집니다.
- 공개 카탈로그 페이지(`/`, `/performances`, `/performances/[musicalId]`, `/seat-views`)는 ISR(`revalidate = 60`)입니다. 공연 관리 저장 API는 `invalidatePerformanceSettings()` 뒤 `revalidatePath`로 해당 페이지를 즉시 무효화합니다. 공개 페이지에 쿠키/요청별 데이터를 추가하면 ISR이 해제되므로 개인화 데이터는 클라이언트나 별도 라우트에서 읽습니다.
- `middleware`는 `sb-…-auth-token` 쿠키가 없는 익명 요청에서는 Supabase 클라이언트를 만들지 않고 통과시킵니다. 익명 공개 조회에 세션 갱신을 강제하지 않습니다.
- 예매·좌석 페이지는 서버에서 `getBookingAccess`와 좌석 현황을 미리 읽어 첫 렌더에 전달하고, 클라이언트는 값이 없을 때만 `/api/booking-period`·`/api/seats`를 호출합니다. `book_musical_seats`의 원자적 재검사는 그대로입니다. 서버 조회는 순차 체인 대신 `Promise.all`/`Promise.allSettled`로 묶습니다.
- 공연 상세 페이지(ISR)가 공개 리뷰 목록도 함께 렌더해 리뷰 탭을 열 때 `/api/reviews`를 다시 호출하지 않습니다. 리뷰 등록·삭제 뒤에는 클라이언트가 최신 목록을 다시 읽습니다.
- 미들웨어는 공개 카탈로그 경로(`/`, `/performances/**`, `/seat-views`, `/club`, `/reviews`)와 공개 읽기(`/api/seats/*`, `GET /api/reviews`)에서 세션 갱신을 건너뜁니다. `middleware.ts` matcher에서도 같은 공개 경로를 제외해 미들웨어 자체가 실행되지 않습니다. 인증이 필요한 `/profile`, 예매 경로, `POST /api/reviews` 등은 기존처럼 갱신합니다. matcher를 바꿀 때는 `/performances/<id>/booking` 같은 하위 경로가 제외되지 않는지 확인합니다.
- `POST /api/bookings/[musicalId]`는 이미 읽은 프로필의 `is_presale_user`를 `getBookingAccess`에 넘겨 프로필 재조회를 없앴고, `requireAdminUser`는 프로필 행을 읽지 않고 역할 RPC만 확인합니다. OAuth 콜백의 초대 링크 `redeem_arte_referral`은 아바타 동기화·프로필 조회와 병렬로 실행합니다.
- 리뷰 섹션은 로그인 여부만으로 관리자 RPC를 미리 호출하지 않고, 작성 토큰 없이 삭제를 시도할 때만 `is_current_user_admin`을 확인합니다(실제 권한은 삭제 API·DB가 재검사).
- `sitemap.xml`과 좌석 시야 페이지는 정적 캐시(ISR)로 제공해 크롤러/방문마다 DB 설정을 다시 읽지 않습니다. 좌석 시야 사진이 등록되면 `generateStaticParams`가 해당 경로를 빌드에 포함합니다.
- `FanExperienceProvider`는 한국 시간 기준 방문 기록과 경험치 스냅샷을 `localStorage`(`arte-fan-visit:<userId>`, `arte-fan-cache:<userId>`)에 저장해 같은 날 재방문(새로고침)에는 `/api/profile/fan-experience`를 다시 호출하지 않습니다. 방문일이 바뀌거나 탭 복귀·활동 변경 이벤트가 있으면 기존처럼 서버에서 갱신합니다.
- 홈 첫 화면 포스터 2개는 `priority`/`fetchPriority="high"`로 즉시 로드하고, 목록 썸네일은 320px WebP(`poster-thumb.webp`), 헤더 로고는 64px WebP(`arte_logo.webp`)를 사용합니다. Supabase 브라우저 SDK는 `AuthProvider`에서 유휴 시간에 동적으로 불러 초기 JS에서 제외합니다.
- 2026-12-18 PageSpeed Insights(모바일, 홈) 기준 성능 96, FCP 0.9s, LCP 2.2s, TBT 80ms, CLS 0이었으며 LCP 이미지 지연 로딩, 이미지 용량(97KiB), `전체 보기` 링크 문구를 수정했습니다.

## 관리자 운영

- 공연 관리: `/admin`에서 기존 3개 공연 정보와 일반 예매 기간을 수정합니다. 시간 입력은 한국 시간입니다. 신규 공연/좌석 배치 생성은 코드·DB 변경이 필요합니다. [공연 관리](docs/admin-performances.md).
- 부원 승인: **부원 승인**에서 요청 이메일과 실제 이름·학번을 별도로 확인합니다. 이름만 있는 후보는 추가 확인이 필요합니다. 일반 승인 요청은 자기 승인 없이 관리자 검토를 거칩니다. 다만 관리자가 발급한 **부원 가입 링크**로 새로 가입한 계정은 명단 일치 확인 후 관리자 승인 없이 자동 승인됩니다. [승인 절차](docs/arte-member-approval.md).
- 선예매: 승인된 부원과 제시원 계정은 선예매 이용 제한이 없고, 수동 권한을 부여한 비부원도 예약당 최대 10석의 기존 제한을 따릅니다. 권한 해제는 DB 판정에 반영되며 재로그인으로 복구되지 않습니다. 시작 전만 허용하고 종료를 우회하지 않습니다. 코드를 발급하지 않습니다. [선예매 규칙](docs/member-presale-two-tickets.md).
- 문의: **사용자 문의**를 관리자가 직접 확인합니다. 외부 알림은 없습니다. 답변은 이 창구에서 덮어쓰지 못하므로 내용을 확인한 뒤 등록합니다. [문의 운영](docs/profile-admin-inquiries.md).
- 추천인 링크: **추천인 링크** 탭에서 링크를 만들어 공유합니다. **선예매 추천 링크**는 새 계정 가입 시 또는 기존 계정의 **초대 코드 등록**(프로필의 초대 코드 카드나 `/join/<token>` 링크)으로 선예매 권한만 부여하며 부원·관리자 권한은 생기지 않습니다. **부원 가입 링크(자동 승인)**는 프로필 이름·학번이 부원 명단과 일치하는 새 계정을 관리자 승인 없이 부원으로 바로 승인하며 공연 관리·선예매 무제한 권한이 부여됩니다(기존 계정에는 적용되지 않음). 링크별 최대 가입 인원과 비활성화로 사용을 통제합니다. [추천인 가입](docs/referral-presale-signup.md).
- 후원 승인: 공연 후원 신청은 카카오뱅크 계좌(예금주 제시원)로 송금하며, **후원 승인** 탭에서 입금 확인 후 승인하면 선예매 권한과 후원자 크레딧이 지급됩니다. [공연 후원](docs/sponsorship.md).

## 예약·계정 문의 대응

- 예약 연결 실패: 완료 프로필의 이름·학번과 미연결 예약의 값을 확인합니다. 입력 정보는 본인 인증이 아니므로 다른 계정 예약을 자동 이전하거나 일괄 연결하지 않습니다.
- 취소: 본인이 `/profile/bookings`에서 확인 후 처리합니다. DB 행은 삭제하지 않고 상태만 취소하며 좌석·선예매 수량·팬 XP에 반영됩니다.
- 재예매: 기간·권한·한도를 먼저 확인하지만 새 좌석 확보를 보장하지 않습니다. 이전 예약을 복구하는 작업이 아닙니다. [예약 동작](docs/owned-reservation-actions.md).
- 탈퇴: 기존 서버 경로로 처리합니다. 예약/리뷰의 FK를 `SET NULL`하는 것만으로 개인정보가 익명화되는 것은 아닙니다. 문의와 방문은 계정 삭제 시 삭제됩니다.

## 캐스트 사진

- `data/musicals.ts`의 캐스트는 `image` 경로를 직접 가지고, DB 전용 공연(지킬 앤 하이드)은 `performance_settings.cast_members` 항목의 `image`를 `applyPerformanceSettings`가 읽습니다. 사진 파일은 `public/<공연>/cast/...`에 두고 160px 아바타를 `lib/poster-thumbnail.ts`의 `castThumbnails`에 매핑합니다. 새 사진을 추가할 때는 `image`에 원본 경로를 넣고 반드시 썸네일 매핑도 함께 추가하며, DB만 바꾸고 앱을 배포하지 않으면 기존 배포본은 `image`를 무시합니다.
- 지킬 앤 하이드 캐스트 프로필 사진은 2026-12-18 요청으로 사이트에서 내렸습니다. `performance_settings.cast_members`의 `image` 키를 제거했고 `public/jekyll-and-hyde/cast/`(원본·thumbs), `castThumbnails` 매핑, 사진 서빙 테스트를 삭제했습니다. 배우·배역·소개·16명 순서는 유지하며 사진 없는 캐스트는 기본 아이콘으로 표시됩니다. `scripts/test-jekyll-and-hyde.mjs`는 상세 HTML에 `/jekyll-and-hyde/cast/`가 없고 삭제된 사진 URL이 404인지 검사합니다.

## 버튼 이동 피드백

- `app/layout.tsx`의 `NavigationFeedback`가 문서 캡처 단계 클릭을 감지해 `data-nav-trigger`가 붙은 버튼/링크에 `data-nav-pending`을 설정합니다. 대기 중에는 `filter: brightness(0.9)`로 살짝 어두워지고, 라벨(아이콘·텍스트) 대신 현재 글자색 계열의 리플( shimmer) 막대가 표시됩니다(`lib/navigation-feedback.ts`, `app/globals.css`의 `[data-nav-pending]`·`arte-nav-ripple`).
- 라우트가 바뀌면(`usePathname`) 자동 해제되고, 취소·실패 대비 12초 안전 타임아웃이 있습니다. 클릭 후 검증 실패 등으로 이동하지 않는 핸들러(예: 좌석 선택 완료)는 `clearNavigationFeedback()`을 호출합니다. 새 이동 버튼을 추가하면 `data-nav-trigger=""`를 붙이고, 비동기 처리 버튼(로딩 스피너·"처리 중…" 문구가 있는 버튼)은 대상이 아닙니다.
- `Button` 공통 클래스에는 `active:brightness-95`가 있어 이동이 아니어도 누르는 동안 살짝 어두워집니다. 회귀 검사는 `scripts/test-navigation-feedback.mjs`.

## 모션 · 전환 (transitions.dev)

- `app/globals.css` 하단에 transitions.dev 레시피를 앱 토큰(`--tabs-*`, `--toast-*`, `--shake-*`, `--acc-*`, `--pulse-*`)으로 적응해 두었습니다. 각 블록의 `prefers-reduced-motion` 가드는 유지합니다.
- 탭 슬라이딩: `components/musical-detail.tsx`의 상세 탭이 `.arte-tabs`/`.arte-tabs-pill`을 사용합니다. 활성 탭의 `offsetLeft`/`offsetWidth`를 pill에 쓰고, 첫 렌더·리사이즈(`ResizeObserver`)에서는 `is-ready`를 잠시 떼어 무애니메이션으로 스냅한 뒤 `requestAnimationFrame`으로 다시 켭니다.
- 토스트: `components/ui/toast.tsx` 루트에 `arte-toast`를 붙여 350ms 상승(fade+scale+blur) / 250ms 퇴장을 적용했습니다. Radix swipe용 `data-[swipe=…]` transform 클래스는 유지해야 합니다(열기 애니메이션은 fill-mode 없이 끝나 swipe transform과 충돌하지 않음).
- 오류 흔들림: 폼/액션 오류 메시지에 `arte-error-shake`를 붙이면 나타날 때 280ms 멀티세그먼트 흔들림이 재생됩니다. 같은 오류를 다시 낼 때는 오류 상태를 먼저 비워 언마운트시키거나 클래스를 뗐다 붙입니다(`profile-form`은 `error ? "arte-error-shake" : ""`).
- 아코디언: `components/auth/fan-experience-card.tsx`의 경험치 기준 안내가 `.arte-acc`(grid rows 0fr↔1fr + 셰브론 scaleY 플립)를 사용합니다. 패딩은 `.arte-acc-panel-inner` 안쪽에만 둡니다.
- 스켈레톤: `components/page-loading.tsx`가 `.arte-skeleton` 펄스를 사용합니다.
- 회귀 검사: `scripts/test-motion-transitions.mjs`.

## 모바일 팝업 (Vaul MobileSheet)

- `components/ui/mobile-sheet.tsx`가 공통 팝업 셸입니다. `<640px`(`max-width: 639px`)에서는 Vaul `Drawer` 바텀시트(드래그 핸들·스와이프/배경/Esc 닫기·safe-area 하단 패딩), `>=640px`에서는 Radix `Dialog`(기존 `.arte-modal` 중앙 모달)로 렌더합니다. 분기는 `hooks/use-media-query.ts`의 `useSyncExternalStore`(SSR 스냅샷 `false`=데스크톱)이며 팝업은 모두 하이드레이션 이후 열리므로 깜빡임이 없습니다. 열림 상태는 항상 `open`/`onOpenChange`로 제어합니다.
- 사용처: `components/layer-popup.tsx`(프로필 사용 안내·팬 등급 상승 축하, `footer` 확인 버튼), `components/sponsorship-dialog.tsx`(홈 후원, 폼 입력 보호를 위해 `handleOnly`), `components/home-visitor-notice.tsx`(첫 방문 안내, 스플래시 종료 후 1회), `components/seat-view-dialog.tsx`(좌석 시야, `handleOnly`·데스크톱 `sm:max-w-3xl`). 네 곳 모두 네이티브 `<dialog>`을 쓰지 않습니다.
- 후원 다이얼로그 콘텐츠는 이제 열릴 때만 포털에 마운트되므로 홈 SSR HTML에는 후원 카드 문구(`아르떼 공연 후원`, `후원하기` 등)만 포함됩니다 — `scripts/test-home-guide.mjs`가 그 기준으로 검사합니다.
- 바텀시트는 `prefers-reduced-motion`에서 `animation/transition-duration: 1ms !important`로 즉시 전환됩니다. Vaul이 런타임에 `<style>`을 주입하므로 CSP `style-src`의 `'unsafe-inline'`을 유지해야 합니다(`next.config.mjs`).
- 회귀 검사: `scripts/test-mobile-sheet.mjs`, `scripts/test-profile-guide.mjs`.

## 장애 확인

| 증상 | 먼저 확인할 것 |
| --- | --- |
| OAuth `redirect_uri_mismatch` | Google·Kakao에는 Supabase `/auth/v1/callback`, Supabase에는 앱 `/auth/callback` 등록 |
| 카카오 KOE004 / KOE006 | Kakao Developers에서 카카오 로그인 활성화(KOE004) 및 Redirect URI 등록(KOE006) |
| 로그인 후 다시 로그인 화면 | 현재 origin의 Redirect URL, 쿠키 전달·갱신, 서버 `getUser()` 검증 |
| API 401/403 | 로그인, 프로필 완료, DB 권한, 예매 기간·부원 한도. 권한을 넓혀 우회하지 않음 |
| API 409 | 좌석 충돌, 선예매 한도, 문의 재시도 키 변경, 이미 답변된 문의 등 응답 코드 |
| Sites 503 | 공개 빌드/런타임 설정 일치, 활성 서버 키, 요청 제한 서비스 연결 |
| 예약 목록이 비어 있음 | 로그인 UUID, 프로필 저장·동기화 결과, 예약 소유권 |

증상·발생 시각·경로·상태 코드만 먼저 기록합니다. 비밀값과 개인정보를 제거한 뒤 원인을 조사합니다. 대응에 새 권한이나 데이터 수정이 필요하면 운영자 승인을 받습니다.

## 배포와 복구

GitHub 소스 동기화와 Sites 발행은 별개입니다. 문서만 수정할 때는 앱/DB 재배포가 필요하지 않습니다. 앱 배포는 [Sites 절차](docs/sites-deployment.md)에 따라 빌드·로컬 Worker 검사·발행 성공을 각각 확인하고 기존 접근 범위를 유지합니다.

복구는 검증된 이전 앱 버전과 DB 호환성을 먼저 확인합니다. DB 변경을 취소해야 하면 데이터와 권한을 보존하는 후속 migration을 검토합니다. 이미 적용한 migration 이력 삭제, 스키마 reset, 과거 SQL 재실행, 강제 push를 복구 수단으로 사용하지 않습니다. 대상과 데이터 영향이 불명확하면 중단하고 운영자에게 확인합니다.

## 알려진 한계

이름·학번 기반 이전 예약 연결은 낮은 보증 수준입니다. 2026-12-03에 관리자 리뷰 삭제 RPC, 레거시 테이블 archive 이동·통합 뷰 `all_reservations`, GraphQL 확장 제거, Email provider 비활성화를 적용했습니다([적용 이력](database/README.md#2026-12-03-적용-이력)). 유출 비밀번호 보호(HIBP)는 Pro 플랜 전용이라 경고가 남을 수 있으나 비밀번호 로그인이 꺼져 있습니다. 내부 테이블 정책 없음/미사용 인덱스 정보는 남아 있습니다. 공연별 예약 테이블을 단일 테이블로 합치는 작업은 별도입니다. 관리자 리뷰 삭제 UI는 앱 재배포 후 운영에 반영됩니다. [DB 구조 및 남은 항목](docs/database-structure.md).
