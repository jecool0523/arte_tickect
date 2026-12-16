import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { test } from "node:test"

const require = createRequire(import.meta.url)
const ts = require("typescript")
const { NextRequest } = require("next/server")
const musicalId = "jekyll-and-hyde"
const table = "jekyll_and_hyde_bookings"
const params = { params: Promise.resolve({ musicalId }) }
const path = `/api/bookings/${musicalId}`
const selectedSeats = ["F1-VIP-R01-L01"]
const period = { start_time: "2099-01-01T00:00:00Z", end_time: "2099-01-02T00:00:00Z" }
const profile = { username: "fixture", display_name: "시험예매자", student_id: "1234", contact_number: "01012345678", profile_completed_at: "now", is_presale_user: true }
const owned = { id: 9, user_id: "verified-owner", name: profile.display_name, student_id: profile.student_id, seat_grade: "VIP", selected_seats: selectedSeats, booking_date: "2026-12-16T00:00:00Z", status: "confirmed" }
const foreign = { ...owned, id: 10, user_id: "another-user", status: "cancelled" }
const musical = { id: musicalId, title: "지킬 앤 하이드", date: "2026년 12월 23일(수)", time: "미정", venue: "신관 4층 대강당" }

function fixture({ user = { id: owned.user_id }, inventoryError = null, admin = false, remaining = 2 } = {}) {
  const calls = []
  const client = {
    auth: { getUser: async () => ({ data: { user } }) },
    from(source) {
      const filters = []
      const data = source === table ? [owned, foreign] : source === "profiles" ? [{ id: owned.user_id, ...profile }] : source === "arte_musical_application_period" ? [{ musical_name: musicalId, ...period }] : []
      const result = () => ({ data: data.filter(row => filters.every(([key, value]) => row[key] === value)), error: source === table ? inventoryError : null })
      const single = async () => ({ ...result(), data: result().data[0] ?? null })
      return {
        select(fields) { calls.push({ source, fields }); return this },
        eq(key, value) { filters.push([key, value]); return this },
        order: async () => result(), single, maybeSingle: single,
        then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject) },
      }
    },
    async rpc(name, args) {
      calls.push({ name, args })
      switch (name) {
        case "is_current_user_admin": return { data: admin }
        case "get_account_presale_allowance": return { data: { limit: 3, used: 3 - remaining, remaining } }
        case "book_musical_seats": return { data: { success: true, bookingId: owned.id, bookingDate: owned.booking_date, presale: true } }
        case "cancel_owned_reservation": return { data: { success: true } }
        default: throw new Error(`Unexpected RPC: ${name}`)
      }
    },
  }
  const overrides = {
    "server-only": {},
    "@/lib/server/supabase-admin": { createServerClient: () => client },
    "@/lib/server/supabase-auth": { createAuthServerClient: async () => client },
    "@/lib/server/rate-limit": { enforceRateLimit: async () => ({ allowed: true }) },
    "@/lib/server/performances": { getLiveMusical: async () => musical },
    "@/lib/server/require-auth": { requireAuthUser: async (next) => {
      if (!user) throw new Error(`LOGIN:${next}`)
      return { user, supabase: client }
    } },
    "@/components/booking-route-page": () => null,
    "@/components/seat-selection-route-page": () => null,
    "@/components/booking-complete-route-page": () => null,
    "@/components/booking-ticket": () => null,
    "@/components/ticket-share-error": () => null,
  }
  const modules = new Map()
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports
    const module = { exports: {} }
    modules.set(file, module)
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
    const localRequire = name => overrides[name] ?? (name.startsWith("@/") ? load([".ts", ".tsx"].map(ext => name.slice(2) + ext).find(existsSync)) : require(name))
    const env = { TICKET_SHARE_SECRET: "test-only-jekyll-booking-signing-secret" }
    new Function("require", "module", "exports", "process", compiled)(localRequire, module, module.exports, { env })
    return module.exports
  }
  return { load, client, calls }
}

const browserHeaders = { "Content-Type": "application/json", Origin: "http://localhost", "Sec-Fetch-Site": "same-origin", "X-ARTE-Booking-Client": "web" }
const jsonRequest = (route, method, body) => new NextRequest(`http://localhost${route}`, { method, headers: browserHeaders, body: JSON.stringify(body) })
const book = (load) => load("app/api/bookings/[musicalId]/route.ts").POST(jsonRequest(path, "POST", { name: owned.name, studentId: owned.student_id, seatGrade: "VIP", selectedSeats }), params)

test("a verified presale booking reaches the existing atomic RPC and signs a show-specific ticket", async () => {
  const { load, calls } = fixture()
  const response = await book(load)
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.equal(data.presale, true)
  assert.deepEqual(calls.find(call => call.name === "get_account_presale_allowance").args, { p_user_id: owned.user_id, p_musical_id: musicalId })
  assert.deepEqual(calls.find(call => call.name === "book_musical_seats").args, { p_musical_id: musicalId, p_user_id: owned.user_id, p_name: owned.name, p_student_id: owned.student_id, p_seat_grade: "VIP", p_selected_seats: selectedSeats, p_special_request: null })
  const ticket = load("lib/ticket-share-token.ts").verifyTicketShareToken(data.shareToken)
  assert.equal(ticket.musicalId, musicalId)
  assert.equal(ticket.bookingId, owned.id)
})

test("booking and period respect auth and exhausted presale allowance", async () => {
  const anonymous = fixture({ user: null })
  assert.equal((await book(anonymous.load)).status, 401)
  assert.equal(anonymous.calls.some(call => call.name === "book_musical_seats"), false)
  const { load, calls } = fixture({ remaining: 0 })
  const response = await load("app/api/booking-period/[musicalId]/route.ts").GET(new NextRequest(`http://localhost/api/booking-period/${musicalId}`), params)
  assert.equal(response.status, 200)
  assert.equal((await response.json()).code, "PRESALE_LIMIT_EXCEEDED")
  assert.equal((await book(load)).status, 403)
  assert.equal(calls.some(call => call.name === "book_musical_seats"), false)
})

test("seat inventory reports only confirmed seats from the Jekyll table", async () => {
  const { load, calls } = fixture()
  const response = await load("app/api/seats/[musicalId]/route.ts").GET(new Request(`http://localhost/api/seats/${musicalId}`), params)
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.deepEqual(data.unavailableSeats["1층"].VIP, selectedSeats)
  assert.equal(data.statistics.total_bookings, 1)
  assert.equal(calls[0].source, table)
})

test("booking, seats, and completion use the live musical and preserve the auth return path", async () => {
  const { load } = fixture()
  const guest = fixture({ user: null })
  for (const suffix of ["", "/seats", "/complete"]) {
    const file = `app/performances/[musicalId]/booking${suffix}/page.tsx`
    const result = await load(file).default(params)
    assert.equal(result.props.musical, musical)
    assert.equal(result.props.seatViewLayout, undefined, "A shared floor plan does not imply shared viewpoint photos")
    await assert.rejects(guest.load(file).default(params), { message: `LOGIN:/performances/${musicalId}/booking${suffix}` })
  }
})

test("a table read error never presents all Jekyll seats as available", async () => {
  const { load } = fixture({ inventoryError: { code: "test-error" } })
  const response = await load("app/api/seats/[musicalId]/route.ts").GET(new Request(`http://localhost/api/seats/${musicalId}`), params)
  assert.equal(response.status, 503)
  assert.equal((await response.json()).success, false)
})

test("owned reservations recognize Jekyll and pass its ID through cancellation", async () => {
  const { load, client, calls } = fixture()
  const { getOwnedReservations, getOwnedReservation } = load("lib/server/reservations.ts")
  const { reservations, unavailable } = await getOwnedReservations(client, owned.user_id)
  assert.equal(unavailable, false)
  assert.equal(reservations.length, 1)
  assert.equal(reservations[0].sourceId, musicalId)
  assert.equal(reservations[0].musicalTitle, musical.title)
  assert.equal((await getOwnedReservation(client, owned.user_id, musicalId, String(owned.id))).id, owned.id)
  assert.equal(await getOwnedReservation(client, owned.user_id, musicalId, String(foreign.id)), null)
  const response = await load("app/api/profile/bookings/[sourceId]/[bookingId]/route.ts").PATCH(jsonRequest(`/api/profile/bookings/${musicalId}/${owned.id}`, "PATCH", { action: "rebook" }), { params: Promise.resolve({ sourceId: musicalId, bookingId: String(owned.id) }) })
  assert.equal(response.status, 200)
  assert.deepEqual(calls.find(call => call.name === "cancel_owned_reservation").args, { p_user_id: owned.user_id, p_source_id: musicalId, p_booking_id: owned.id, p_for_rebooking: true })
})

test("shared Jekyll tickets resolve against the Jekyll table and mask personal data", async () => {
  const { load, calls } = fixture()
  const { createTicketShareToken } = load("lib/ticket-share-token.ts")
  const shared = load("app/tickets/[shareToken]/page.tsx").default
  const result = await shared({ params: Promise.resolve({ shareToken: createTicketShareToken(musicalId, owned.id) }) })
  const { ticket } = result.props.children.props.children[1].props
  assert.equal(ticket.musicalTitle, musical.title)
  assert.equal(ticket.musicalDate, musical.date)
  assert.equal(ticket.studentId, "**34")
  assert.notEqual(ticket.name, owned.name)
  assert.equal(calls[0].source, table)
  const cancelled = await shared({ params: Promise.resolve({ shareToken: createTicketShareToken(musicalId, foreign.id) }) })
  assert.equal(cancelled.props.reason, "not-found")
})

test("admin booking statistics include Jekyll without changing the period list", async () => {
  const { load } = fixture({ admin: true })
  const response = await load("app/api/admin/booking-stats/route.ts").GET(new NextRequest("http://localhost/api/admin/booking-stats"))
  assert.equal(response.status, 200)
  const { stats } = await response.json()
  assert.deepEqual(stats.jekyll_and_hyde, { total_bookings: 1, total_seats: 1, unique_users: 1 })
  assert.equal(stats.periods[0].musical_name, musicalId)
})
