import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const ts = require("typescript")
const { NextRequest } = require("next/server")

let user = null, rate = { allowed: true, unavailable: false }, result = { data: null, error: null }
const calls = []
const mocks = {
  "server-only": {},
  "@/lib/server/supabase-auth": { createAuthServerClient: async () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }) },
  "@/lib/server/supabase-admin": { createServerClient: () => ({ rpc: async (name, args) => { calls.push({ name, args }); return result } }) },
  "@/lib/server/rate-limit": { enforceRateLimit: async () => rate },
}
function load(file) {
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText
  new Function("require", "module", "exports", source)(name => mocks[name] ?? (name.startsWith("@/") ? load(name.slice(2) + ".ts") : require(name)), module, module.exports)
  return module.exports
}
const route = load("app/api/profile/referral/route.ts")
const path = "/api/profile/referral"
const token = "A".repeat(64)
const request = (body = { token }, headers = {}) => new NextRequest(`http://localhost${path}`, {
  method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost", "Sec-Fetch-Site": "same-origin", ...headers },
  body: JSON.stringify(body),
})
assert.equal((await route.POST(request())).status, 401)
user = { id: "verified-user" }
assert.equal((await route.POST(request({ token }, { Origin: "https://evil.invalid" }))).status, 403)
assert.equal((await route.POST(request({ token }, { "Sec-Fetch-Site": "cross-site" }))).status, 403)
for (const body of [{}, { token: "short" }, { token: "z".repeat(64) }, { token, extra: true }, { token: "a".repeat(129) }])
  assert.equal((await route.POST(request(body))).status, 400)
assert.equal(calls.length, 0, "Unauthenticated and invalid requests never reach the referral RPC")

result = { data: { success: true, kind: "presale", existingAccount: true }, error: null }
const success = await route.POST(request())
assert.equal(success.status, 200)
assert.match(success.headers.get("Cache-Control"), /private.*no-store/)
assert.deepEqual(calls.at(-1), { name: "redeem_arte_referral", args: { p_user_id: "verified-user", p_token: "a".repeat(64) } })
assert.deepEqual(await success.json(), { success: true, kind: "presale", existingAccount: true, alreadyApplied: false })

for (const [code, status] of [
  ["INVALID_INPUT", 400], ["INVALID_LINK", 404], ["INACTIVE", 400], ["EXHAUSTED", 400],
  ["NOT_ELIGIBLE", 403], ["ALREADY_REDEEMED", 409], ["ALREADY_PRESALE", 409], ["NEW_ACCOUNT_ONLY", 400], ["USER_NOT_FOUND", 404],
]) {
  result = { data: { success: false, code }, error: null }
  assert.equal((await route.POST(request())).status, status, code)
}
result = { data: null, error: { code: "DOWN" } }
assert.equal((await route.POST(request())).status, 503)
rate = { unavailable: true }; assert.equal((await route.POST(request())).status, 503)
rate = { allowed: false }; assert.equal((await route.POST(request())).status, 429)

const migration = readFileSync("database/changes/redeem-invite-code-existing-accounts.sql", "utf8")
assert.match(migration, /v_existing := v_profile\.profile_completed_at is not null/)
assert.match(migration, /NEW_ACCOUNT_ONLY/)
assert.match(migration, /ALREADY_PRESALE/)
assert.match(migration, /existingAccount/)
assert.match(migration, /grant execute on function public\.redeem_arte_referral\(uuid, text\) to service_role/)
console.log("Invite code API auth/origin/validation/rate limits, existing-account RPC binding, error mapping and migration privileges passed.")
