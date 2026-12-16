# 취약점 · UI/UX 점검 대응 (2026-12)

Notion 문서 「아르떼 티켓 예매 사이트 취약점 분석, UI/UX 문제점, 대응책」의 항목별 확인 결과와 보완 내용이다.

## 1. 예매 기간이 아닌데 예매 화면에 접근

- `accessGranted`는 서버가 내려준 예매 가능 여부를 UI 이동에만 반영하는 값이며, 실제 권한은 `book_musical_seats` RPC와 `getBookingAccess`가 거래마다 다시 확인한다.
- 좌석 선택 페이지(`/performances/[musicalId]/booking/seats`)도 서버 컴포넌트에서 `getBookingAccess`를 확인해 예매 기간이 아니거나 권한이 없으면 예매 페이지로 redirect한다.
- `sessionStorage`의 예매 초안에는 `accessGranted`를 저장하지 않는다. 저장소를 `true`로 변조해도 hydration 시 `false`로 초기화되고, 서버 페이지 가드와 예매 API가 각각 차단한다.
- 이전 선예매 코드(`presaleKey`)와 `/api/presale-keys/validate`는 폐기되어 410을 반환한다.

## 2. 원격 HTTP 요청으로 예매 시도

- 예매 API `POST /api/bookings/:musicalId`는 ① Supabase 세션의 실제 사용자 확인 ② 프로필 완성 확인 ③ Origin·`Sec-Fetch-Site`·`X-ARTE-Booking-Client: web` 검사 ④ IP·사용자 기준 rate limit(5회/5분) ⑤ 서버의 예매 기간·권한 재확인 ⑥ `book_musical_seats` RPC의 원자적 재검사를 모두 통과해야 한다.
- 위 조건을 만족하는 로그인 사용자의 자동화 요청을 추가로 막기 위해 **선택적 Cloudflare Turnstile**을 지원한다. Vercel/Sites 환경 변수에 `NEXT_PUBLIC_TURNSTILE_SITE_KEY`와 `TURNSTILE_SECRET_KEY`를 모두 설정하면 예매 페이지에 Turnstile 위젯이 표시되고, 서버가 `siteverify`에서 토큰을 검증한 뒤에만 예매 RPC를 호출한다. 토큰 누락·검증 실패는 403, 인증 서버 장애는 503으로 예매를 차단한다.
  - 키를 설정하지 않으면 위젯 없이 기존 보호(로그인·Origin/헤더 검증·rate limit·원자적 RPC)로 동작한다. Turnstile을 켜려면 Cloudflare 대시보드에서 사이트를 추가해 사이트 키와 시크릿 키를 발급받고 배포 환경 변수에 등록한 뒤 재배포한다. 비밀 키는 저장소나 채팅에 기록하지 않는다.
  - CSP(`next.config.mjs`)에 `challenges.cloudflare.com` script/frame/connect 허용을 추가했다.

## 3. 예매자 명단 조회

- 레거시 `GET /api/bookings`, `GET /api/bookings/:musicalId`, `POST /api/bookings/verify`는 모두 410을 반환하며 DB 조회를 수행하지 않는다.
- 좌석 현황 API는 확정 예약의 좌석 등급·좌석 번호와 집계값만 반환하고 이름·학번·이메일은 반환하지 않는다.
- 공개 페이지와 세션 응답은 `private, no-store` 정책을 유지한다.

## 4. 좌석 선택 · 관람 신청 UI

- **전체 화면 버튼**: `useFullscreen` 훅으로 좌석 선택 컨테이너에 `requestFullscreen()`을 호출한다. 전체 화면 상태에서 버튼이 `Minimize2` 아이콘과 `전체 화면 종료` 레이블로 바뀌고, `fullscreenchange`로 Esc 종료도 동기화한다. 요청이 거부되면 오류 문구를 표시한다.
- **전체 해제**: `onClearSeats`가 선택 좌석·등급·관람자 입력을 한 번에 비운다. 좌석 표에서 선택된 좌석을 다시 누르면 해제되고, 선택된 좌석 목록의 개별 배지에도 `✕` 취소 버튼이 있다.
- **관람 신청 페이지**: 헤더 뒤로가기 버튼, `좌석 변경` 버튼, 하단 4탭 내비게이션이 각각 공연 상세·좌석 선택·해당 탭으로 이동한다.
- **예매 내역**: `/profile/bookings`은 `AccountPageShell`을 사용해 하단 4탭 내비게이션을 표시한다.

## 검증

- `scripts/test-booking-ui.mjs`: 전체 해제·개별 취소·전체 화면 상태·저장소 변조 시 `accessGranted` 초기화 확인
- `scripts/test-account-presale.mjs`: 외부 API 차단·예매 기간/권한 검사·Turnstile 필수/성공/실패/장애 처리
- `scripts/security-regression.mjs`: 레거시 명단 API 410, 좌석 페이지 서버 가드, Turnstile 연동, CSP 확인
- `scripts/test-profile-form.mjs`, `scripts/test-profile-navigation.mjs`: 관람 신청/예매 내역 하단 내비게이션과 화면 이동 확인
