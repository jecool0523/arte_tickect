import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { Script } from "node:vm"
const require = createRequire(import.meta.url)
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
function load(filename, mocks = {}) {
  const exports = {}
  const source = ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  new Script(source, { filename }).runInNewContext({ exports, URL, URLSearchParams, console, require: (name) => name in mocks ? mocks[name] : require(name) })
  return exports
}
const profile = load("lib/profile.ts")
const reservationModel = load("lib/reservations.ts", { "@/data/musicals": { getMusicalById: () => null } })
const reservationQueries = load("lib/server/reservations.ts", { "server-only": {}, "@/lib/reservations": reservationModel })
const stub = (name) => ({ __esModule: true, default: (props) => React.createElement("div", { "data-component": name }, name === "ProfileForm" ? props.initialUsername : props.children) })
let user = null, savedProfile = null, syncCalls = 0, isAdmin = false, roleGate = null, profileGate = null, syncGate = null, syncLinked = 0
const events = []
const reads = []
const referralCalls = []
const client = {
  rpc: async (name) => {
    if (name === "is_current_user_admin") { events.push("role"); if (roleGate) await roleGate; return { data: isAdmin, error: null } }
    if (name === "get_arte_membership_state") { events.push("membership"); return { data: { eligible: true, status: "unanswered" }, error: null } }
    if (name === "get_arte_sponsorship_state") { events.push("sponsorship"); return { data: { sponsor: false, totalCredit: 0, approvedCount: 0, pendingCount: 0 }, error: null } }
    throw new Error(`Unexpected RPC: ${name}`)
  },
  auth: { getUser: async () => ({ data: { user }, error: null }) },
  from: (table) => ({ select: () => ({ eq: (column, id) => {
    reads.push({ table, column, id })
    assert.equal(id, "self", "Only the verified user's data is queried")
    return { maybeSingle: async () => { events.push("profile"); if (profileGate) await profileGate; return { data: savedProfile, error: null } }, order: async () => { events.push("booking"); return { data: [], error: null } } }
  } }) }),
}
const mocks = {
  "@/lib/profile": profile,
  "@/lib/fan-experience": load("lib/fan-experience.ts"),
  "@/lib/server/reservations": reservationQueries,
  "@/lib/server/supabase-auth": { createAuthServerClient: async () => client },
  "@/lib/server/supabase-admin": { createServerClient: () => ({ rpc: async (name, args) => {
    if (name === "get_account_fan_activity") return { data: { bookingCount: 1, reviewCount: 0, visitCount: 2, visitedToday: true, visitDate: "2026-10-06" }, error: null }
    referralCalls.push({ name, args }); return { data: { success: true }, error: null }
  } }) },
  "@/lib/server/profile-onboarding": { syncLegacyBookings: async (id) => { assert.equal(id, "self"); syncCalls++; events.push("sync"); if (syncGate) await syncGate; return { success: true, linked_count: syncLinked } } },
  "@/components/ui/card": Object.fromEntries(["Card", "CardContent", "CardHeader", "CardTitle"].map((name) => [name, stub(name).default])),
  "@/components/ui/button": { Button: stub("Button").default },
  "next/link": stub("Link"),
}
for (const name of ["account-page-shell", "login-card", "profile-form", "logout-button", "account-delete-button", "sync-profile-button", "fan-experience-card", "profile-guide", "arte-membership-card", "invite-code-card", "support-inquiries"]) mocks[`@/components/auth/${name}`] = stub(name)
const Page = load("app/profile/page.tsx", mocks).default
assert.match(renderToStaticMarkup(await Page()), /data-component="login-card"/)
assert.equal(syncCalls, 0)
assert.equal(reads.length, 0, "Anonymous visitors do not query private data")
user = { id: "self", email: "Alice123@example.org", user_metadata: {}, app_metadata: {} }
savedProfile = { display_name: null, student_id: null, username: null, contact_number: null }
const incomplete = renderToStaticMarkup(await Page())
assert.match(incomplete, /내 정보를 알려주세요/)
assert.match(incomplete, /Alice123/)
assert.equal(syncCalls, 0, "Incomplete users do not claim bookings")
assert.match(incomplete, /data-component="support-inquiries"/, "Incomplete profiles can still contact support")
assert.doesNotMatch(incomplete, /data-component="arte-membership-card"/, "Membership needs a saved profile")
assert.equal(reads.filter((r) => r.table !== "profiles").length, 0)
savedProfile = { ...savedProfile, display_name: "테스트", student_id: "1323", username: "Alice123", contact_number: "01012345678", profile_completed_at: "2026-10-06" }
assert.match(renderToStaticMarkup(await Page()), /내 예약 내역 보기/)
assert.match(renderToStaticMarkup(await Page()), /data-component="arte-membership-card"/)
assert.equal(syncCalls, 2)
const bookingTables = ["dead_poets_society_bookings", "rent_bookings", "toctoc_bookings", "jekyll_and_hyde_bookings", "arte_musical_tickets"]
assert.deepEqual(reads.filter((r) => r.column === "user_id").map((r) => r.table), [...bookingTables, ...bookingTables])
assert.doesNotMatch(renderToStaticMarkup(await Page()), /관리자 · 공연 관리/)
isAdmin = true
assert.match(renderToStaticMarkup(await Page()), /관리자 · 공연 관리/)
isAdmin = false
// Independent role/profile/membership reads must overlap; booking reads and legacy claiming overlap after profile loads.
let releaseRole, releaseProfile, releaseSync
roleGate = new Promise(resolve => { releaseRole = resolve })
profileGate = new Promise(resolve => { releaseProfile = resolve })
syncGate = new Promise(resolve => { releaseSync = resolve })
events.length = 0
const pendingPage = Page()
await new Promise(setImmediate)
assert.deepEqual(events, ["role", "profile", "membership", "sponsorship"], "Role, profile, membership and sponsorship reads start together after user verification")
releaseRole(); releaseProfile()
await new Promise(setImmediate)
assert.equal(events.filter(event => event === "sync").length, 1, "Legacy claiming starts after the completed profile is known")
assert.equal(events.filter(event => event === "booking").length, bookingTables.length, "Initial ticket read overlaps legacy claiming")
releaseSync(); await pendingPage
assert.equal(events.filter(event => event === "booking").length, bookingTables.length, "No second read when nothing was linked")
syncLinked = 1; events.length = 0
await Page()
assert.equal(events.filter(event => event === "booking").length, bookingTables.length * 2, "Linked legacy tickets trigger one fresh ticket read")
syncLinked = 0
roleGate = null; profileGate = null; syncGate = null
const Login = load("app/login/page.tsx", { ...mocks, "next/navigation": { redirect: (location) => { throw new Error(`REDIRECT:${location}`) } } }).default
savedProfile = null
await assert.rejects(Login({ searchParams: Promise.resolve({ next: "/profile" }) }), /REDIRECT:\/profile$/)
await assert.rejects(Login({ searchParams: Promise.resolve({ next: "/performances/rent/booking" }) }), /REDIRECT:\/profile\/setup\?next=/)
const callback = load("app/auth/callback/route.ts", {
  ...mocks,
  "@/lib/server/supabase-auth": { createAuthServerClient: async () => ({ ...client, auth: { exchangeCodeForSession: async () => ({ data: { user }, error: null }) } }) },
  "@/lib/server/sync-profile": { syncProfileFromAuth: async () => ({ success: true }) },
  "next/server": { NextResponse: Response },
})
const request = (next) => ({ nextUrl: new URL(`https://app.example.org/auth/callback?code=sample&next=${encodeURIComponent(next)}`) })
const profileRedirect = await callback.GET(request("/profile"))
assert.equal(profileRedirect.status, 307)
assert.equal(profileRedirect.headers.get("Location"), "/profile", "OAuth must keep the origin that received the session cookie")
assert.match(profileRedirect.headers.get("Cache-Control"), /private.*no-store/)
const setup = new URL((await callback.GET(request("/performances/rent/booking"))).headers.get("Location"), "https://app.example.org")
assert.equal(setup.pathname, "/profile/setup")
assert.equal(setup.searchParams.get("next"), "/performances/rent/booking")
const referralToken = "a".repeat(64)
await callback.GET({ nextUrl: new URL(`https://app.example.org/auth/callback?code=sample&next=%2Fprofile&ref=${referralToken}`) })
assert.equal(referralCalls.length, 1)
assert.equal(referralCalls[0].name, "redeem_arte_referral")
assert.equal(referralCalls[0].args.p_user_id, "self")
assert.equal(referralCalls[0].args.p_token, referralToken, "New account redeems a valid referral token during OAuth callback")
savedProfile = { username: "Alice123", display_name: "테스트", student_id: "1323", contact_number: "01012345678", profile_completed_at: "2026-10-06" }
await callback.GET({ nextUrl: new URL(`https://app.example.org/auth/callback?code=sample&next=%2Fprofile&ref=${referralToken}`) })
assert.equal(referralCalls.length, 2, "Existing accounts can register an invite code during OAuth callback")
assert.equal(referralCalls[1].args.p_user_id, "self")
assert.equal(referralCalls[1].args.p_token, referralToken)
for (const next of ["https://evil.invalid", "https://app.example.org//evil.invalid", "/\\evil.invalid", "/.//evil.invalid"]) {
  assert.equal((await callback.GET(request(next))).headers.get("Location"), "/", next)
}
assert.equal((await callback.GET(request("/performances/rent?stage=1#cast"))).headers.get("Location"), "/performances/rent?stage=1#cast")
const card = readFileSync("components/auth/login-card.tsx", "utf8")
assert.ok(card.includes("OAuthLoginButton"))
assert.doesNotMatch(card, /EmailAuth|type="password"|회원가입/)
// The rendered profile prefetch policy is verified in test-navigation-performance.mjs.
console.log("Profile destination for all user states, private reads, shared sign-in UI and booking onboarding callbacks passed.")
