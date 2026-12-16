import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url), ts = require("typescript"), { NextRequest } = require("next/server")

let user = null, isAdmin = false, adminError = null, rate = { allowed: true }, calls = []
let result = { data: null, error: null }
const mocks = {
  "server-only": {},
  "@/lib/server/supabase-auth": {
    createAuthServerClient: async () => ({
      auth: { getUser: async () => ({ data: { user }, error: null }) },
      rpc: async () => ({ data: isAdmin, error: adminError }),
    }),
  },
  "@/lib/server/supabase-admin": {
    createServerClient: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return result } }),
  },
  "@/lib/server/rate-limit": { enforceRateLimit: async () => rate },
}
function load(file) {
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  new Function("require", "module", "exports", source)(name =>
    mocks[name] ?? (name.startsWith("@/") ? load(name.slice(2) + ".ts") : require(name)), module, module.exports)
  return module.exports
}

const profileRoute = load("app/api/profile/sponsorships/route.ts")
const adminRoute = load("app/api/admin/sponsorships/route.ts")
const request = (url, method, body, headers = {}) => new NextRequest(`http://localhost${url}`, {
  method, headers: { "Content-Type": "application/json", Origin: "http://localhost", "Sec-Fetch-Site": "same-origin", ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})
const profilePath = "/api/profile/sponsorships", adminPath = "/api/admin/sponsorships"
const sponsorBody = { amount: 10000, message: " 응원합니다 " }

assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody))).status, 401)
for (const method of ["GET", "PATCH"]) assert.equal((await adminRoute[method](request(adminPath, method, method === "PATCH" ? {} : undefined))).status, 401)
assert.equal(calls.length, 0, "No RPC before authentication")

user = { id: "verified-user" }
assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody, { Origin: "https://evil.invalid" }))).status, 403)
assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody, { "Sec-Fetch-Site": "cross-site" }))).status, 403)
assert.equal((await profileRoute.POST(request(`${profilePath}?amount=10000`, "POST", sponsorBody))).status, 400)
for (const body of [{ amount: 999 }, { amount: 1000001 }, { amount: "10000" }, { amount: 10000, extra: true }, { amount: 10000, message: "가".repeat(1001) }, {}])
  assert.equal((await profileRoute.POST(request(profilePath, "POST", body))).status, 400)
assert.equal(calls.length, 0)

result = { data: { success: true, sponsorship: { id: "11111111-1111-4111-8111-111111111111", amount: 10000, message: "응원합니다", status: "pending" } }, error: null }
const submitted = await profileRoute.POST(request(profilePath, "POST", sponsorBody))
assert.equal(submitted.status, 200)
assert.match(submitted.headers.get("Cache-Control"), /private.*no-store/)
assert.equal(submitted.headers.get("Vary"), "Cookie")
assert.deepEqual(calls.at(-1), { name: "submit_arte_sponsorship", args: { p_user_id: "verified-user", p_amount: 10000, p_message: "응원합니다" } })
assert.equal((await submitted.json()).sponsorship.status, "pending")

result = { data: { success: false, code: "EMAIL_UNVERIFIED" }, error: null }
assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody))).status, 403)
result = { data: null, error: { code: "DOWN" } }
assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody))).status, 503)
rate = { unavailable: true }; assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody))).status, 503)
rate = { allowed: false }; assert.equal((await profileRoute.POST(request(profilePath, "POST", sponsorBody))).status, 429)
rate = { allowed: true }

for (const method of ["GET", "PATCH"]) assert.equal((await adminRoute[method](request(adminPath, method, method === "PATCH" ? { sponsorshipId: "11111111-1111-4111-8111-111111111111", approve: true, depositConfirmed: true } : undefined))).status, 403)
isAdmin = true
adminError = { code: "DOWN" }; assert.equal((await adminRoute.GET(request(adminPath, "GET"))).status, 503); adminError = null

result = { data: { success: true, requests: [], total: 0 }, error: null }
const listed = await adminRoute.GET(request(adminPath, "GET"))
assert.equal(listed.status, 200)
assert.deepEqual(calls.at(-1), { name: "list_arte_sponsorship_requests", args: { p_admin_id: "verified-user" } })
assert.equal((await adminRoute.GET(request(`${adminPath}?pending=1`, "GET"))).status, 400)

const review = { sponsorshipId: "11111111-1111-4111-8111-111111111111", approve: true, depositConfirmed: true }
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", { ...review, depositConfirmed: false }))).status, 400)
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", { ...review, sponsorshipId: "not-a-uuid" }))).status, 400)
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", { ...review, adminId: "forged" }))).status, 400)
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", review, { "Sec-Fetch-Site": "cross-site" }))).status, 403)

result = { data: { success: true, status: "approved" }, error: null }
const approved = await adminRoute.PATCH(request(adminPath, "PATCH", review))
assert.equal(approved.status, 200)
assert.deepEqual(calls.at(-1), { name: "review_arte_sponsorship", args: { p_admin_id: "verified-user", p_sponsorship_id: review.sponsorshipId, p_approve: true } })
assert.equal((await approved.json()).status, "approved")
result = { data: { success: true, status: "rejected" }, error: null }
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", { sponsorshipId: review.sponsorshipId, approve: false }))).status, 200, "Rejection does not require deposit confirmation")
result = { data: { success: false, code: "ALREADY_REVIEWED" }, error: null }
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", review))).status, 409)
result = { data: { success: false, code: "SELF_APPROVAL_FORBIDDEN" }, error: null }
assert.equal((await adminRoute.PATCH(request(adminPath, "PATCH", review))).status, 403)

const transfer = load("lib/sponsorship.ts")
assert.equal(transfer.SPONSOR_TRANSFER.bank, "카카오뱅크")
assert.equal(transfer.SPONSOR_TRANSFER.accountNumber, "3333383376277")
assert.equal(transfer.SPONSOR_TRANSFER.holder, "제시원")
const link = new URL(transfer.sponsorTossTransferLink(20000))
assert.equal(link.protocol, "supertoss:")
assert.equal(link.hostname, "send")
assert.equal(link.searchParams.get("bank"), "카카오뱅크")
assert.equal(link.searchParams.get("accountNo"), "3333383376277")
assert.equal(link.searchParams.get("amount"), "20000")

const sql = readFileSync("database/changes/arte-sponsorships.sql", "utf8")
assert.match(sql, /revoke all on private\.arte_sponsorships from public, anon, authenticated/)
assert.match(sql, /public\.get_arte_sponsorship_state\(uuid\),[\s\S]*to service_role/)
assert.match(sql, /public\.review_arte_sponsorship\(uuid,uuid,boolean\) to service_role/)
assert.match(sql, /is_admin for share/)
assert.match(sql, /is_presale_user = true/)
console.log("Sponsorship API auth/origin/input/rate limits, admin review, transfer link and DB privileges passed.")
