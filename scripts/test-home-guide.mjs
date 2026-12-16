import assert from "node:assert/strict"

const base = process.argv[2] ?? "http://127.0.0.1:3100"
async function get(path) {
  const response = await fetch(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(30000) })
  assert.equal(response.status, 200, path)
  return response.text()
}
const home = await get("/")
assert.doesNotMatch(home, /aria-label="자동 넘김 (?:재생|일시 정지)"/)
assert.match(home, /aria-label="다음 카드"/)
assert.ok(!home.includes('href="/reviews"'), "No separate reviews link")
assert.match(home, /id="recent-review"/)
assert.ok(home.indexOf('id="performance-list-heading"') < home.indexOf('id="home-review-heading"'), "Recent reviews follow the performance list")
assert.ok(home.indexOf('id="home-review-heading"') < home.indexOf('id="home-info-heading"'), "Usage guide follows recent reviews")
assert.match(home, /aria-roledescription="캐러셀"/)
assert.match(home, /aria-label="다음 리뷰"/)
assert.match(home, /아르떼 공연 후원/)
assert.match(home, /후원 신청하고 송금 링크 받기/)
assert.match(home, /공연 선예매 권한/)
assert.match(home, /후원자 크레딧/)
assert.match(home, /href="\/seat-views"/)
const introUrl = "https://arte-randingpage.vercel.app/"
assert.ok(home.includes(`<a href="${introUrl}"`), "Home card goes directly to ARTE introduction")
assert.ok(!home.includes('href="/club"'), "No internal club navigation")
const club = await fetch(new URL("/club", base), { redirect: "manual", signal: AbortSignal.timeout(30000) })
assert.equal(club.status, 307)
assert.equal(club.headers.get("location"), introUrl)
const reviews = await fetch(new URL("/reviews", base), { redirect: "manual", signal: AbortSignal.timeout(30000) })
assert.equal(reviews.status, 307)
assert.equal(new URL(reviews.headers.get("location"), base).hash, "#recent-review")
assert.match(await get("/seat-views"), /<h1[^>]*>좌석별 시야<\/h1>/)
for (const path of ["/login", "/profile", "/profile/bookings"]) {
  const page = await get(path)
  assert.match(page, /Google로 계속하기/, path)
  assert.doesNotMatch(page, /카카오로 계속하기/, path)
}
console.log("Home guide destinations, carousel controls and Google-only login passed.")
