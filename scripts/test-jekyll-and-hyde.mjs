import assert from "node:assert/strict"
import { test } from "node:test"

const base = process.argv[2] ?? "http://127.0.0.1:3117"
const slug = "/performances/jekyll-and-hyde"
const get = (path) => fetch(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(15000) })
const date = "2026년 12월 23일(수)"

test("home and catalog cards show the new poster and date instead of venue", async () => {
  for (const route of ["/", "/performances"]) {
    const response = await get(route)
    assert.equal(response.status, 200)
    const card = (await response.text()).split(`href="${slug}"`)[1]?.split("</a>")[0]
    assert.ok(card, `${route}: new show card is present`)
    assert.ok(card.includes("지킬 앤 하이드"))
    assert.ok(card.includes(date))
    assert.ok(card.includes("/jekyll-and-hyde/poster-thumb.webp"))
    assert.ok(!card.includes("신관 4층 대강당"))
  }
})

test("show detail has the supplied venue, full poster and booking CTA", async () => {
  const response = await get(slug)
  assert.equal(response.status, 200)
  const html = await response.text()
  for (const value of ["지킬 앤 하이드", date, "신관 4층 대강당", "/jekyll-and-hyde/poster.png", "예매하기"]) assert.ok(html.includes(value), value)
  assert.match(html, /class="[^"]*rounded-2xl[^"]*"[^>]*>\s*<div[^>]*>\s*<img[^>]*class="object-cover"[^>]*src="\/jekyll-and-hyde\/poster-hero.webp"/)
  assert.match(html, /fetchPriority="high"|fetchpriority="high"/)
  for (const path of ["poster.png", "poster-thumb.webp", "poster-hero.webp"]) {
    const asset = await get(`/jekyll-and-hyde/${path}`)
    assert.equal(asset.status, 200)
    assert.match(asset.headers.get("content-type"), /^image\/(png|webp)$/)
  }
  assert.ok(!html.includes("/jekyll-and-hyde/cast/"), "taken-down cast profile photos are not referenced")
  for (const actor of ["구민찬", "박근우", "제시원", "정세훈", "김청휘", "심휘", "김현우", "김우찬", "곽승현"]) {
    assert.ok(html.includes(actor), `cast member ${actor} remains listed without a photo`)
  }
  const removedPhoto = await get("/jekyll-and-hyde/cast/thumbs/gu-minchan.webp")
  assert.equal(removedPhoto.status, 404, "removed cast profile photo asset is gone")
})

test("booking period and seat inventory are available without booking a seat", async () => {
  const response = await get("/api/booking-period/jekyll-and-hyde")
  assert.equal(response.status, 200)
  const period = await response.json()
  assert.equal(period.success, true)
  assert.ok(Date.parse(period.startTime) < Date.parse(period.endTime))
  const seats = await get("/api/seats/jekyll-and-hyde")
  assert.equal(seats.status, 200)
  const inventory = await seats.json()
  assert.equal(inventory.success, true)
  assert.deepEqual(Object.keys(inventory.unavailableSeats["1층"]).sort(), ["R석", "VIP"])
  assert.deepEqual(Object.keys(inventory.unavailableSeats["2층"]), ["S석"])
})
