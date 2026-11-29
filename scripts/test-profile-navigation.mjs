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
let user = null, savedProfile = null, syncCalls = 0, isAdmin = false, roleGate = null, profileGate = null, syncGate = null
const events = []
const reads = []
const client = {
  rpc: async () => { events.push("role"); if (roleGate) await roleGate; return { data: isAdmin, error: null } },
  auth: { getUser: async () => ({ data: { user }, error: null }) },
  from: (table) => ({ select: () => ({ eq: (column, id) => {
    reads.push({ table, column, id })
    assert.equal(id, "self", "Only the verified user's data is queried")
    return { maybeSingle: async () => { events.push("profile"); if (profileGate) await profileGate; return { data: savedProfile, error: null } }, order: async () => { events.push("booking"); return { data: [], error: null } } }
  } }) }),
}
const mocks = {
  "@/lib/profile": profile,
  "@/lib/server/reservations": reservationQueries,
  "@/lib/server/supabase-auth": { createAuthServerClient: async () => client },
  "@/lib/server/supabase-admin": { createServerClient: () => ({ rpc: async () => ({ data: { success: true, email_confirmed: true }, error: null }) }) },
  "@/lib/server/profile-onboarding": { syncLegacyBookings: async (id) => { assert.equal(id, "self"); syncCalls++; events.push("sync"); if (syncGate) await syncGate; return { success: true } } },
  "@/components/ui/card": Object.fromEntries(["Card", "CardContent", "CardHeader", "CardTitle"].map((name) => [name, stub(name).default])),
  "@/components/ui/button": { Button: stub("Button").default },
  "next/link": stub("Link"),
}
for (const name of ["account-page-shell", "login-card", "profile-form", "logout-button", "account-delete-button", "resend-confirmation-button", "sync-profile-button", "fan-experience-card", "profile-guide", "arte-membership-card", "support-inquiries"]) mocks[`@/components/auth/${name}`] = stub(name)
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
assert.equal(reads.filter((r) => r.column === "user_id").length, 8)
assert.doesNotMatch(renderToStaticMarkup(await Page()), /관리자 · 공연 관리/)
isAdmin = true
assert.match(renderToStaticMarkup(await Page()), /관리자 · 공연 관리/)
isAdmin = false
// Independent role/profile reads must overlap, but booking reads must wait for claiming.
let releaseRole, releaseProfile, releaseSync
roleGate = new Promise(resolve => { releaseRole = resolve })
profileGate = new Promise(resolve => { releaseProfile = resolve })
syncGate = new Promise(resolve => { releaseSync = resolve })
events.length = 0
const pendingPage = Page()
await new Promise(setImmediate)
assert.deepEqual(events, ["role", "profile"], "Role and profile reads start together after user verification")
releaseRole(); releaseProfile()
await new Promise(setImmediate)
assert.deepEqual(events, ["role", "profile", "sync"], "No booking read races the legacy booking sync")
releaseSync(); await pendingPage
assert.equal(events.filter(event => event === "booking").length, 4)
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
savedProfile = { username: "Alice123", display_name: "테스트", student_id: "1323", contact_number: "01012345678", profile_completed_at: "2026-10-06" }
for (const next of ["https://evil.invalid", "https://app.example.org//evil.invalid", "/\\evil.invalid", "/.//evil.invalid"]) {
  assert.equal((await callback.GET(request(next))).headers.get("Location"), "/", next)
}
assert.equal((await callback.GET(request("/performances/rent?stage=1#cast"))).headers.get("Location"), "/performances/rent?stage=1#cast")
const card = readFileSync("components/auth/login-card.tsx", "utf8")
assert.ok(card.includes("OAuthLoginButton"))
assert.doesNotMatch(card, /EmailAuth|type="password"|회원가입/)
assert.ok(readFileSync("components/app-bottom-nav.tsx", "utf8").includes('prefetch={item.section === "profile" ? false'))
console.log("Profile destination for all user states, private reads, Google-only UI and booking onboarding callbacks passed.")
