import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const require = createRequire(import.meta.url)
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const { NextRequest } = require("next/server")

const root = process.cwd()
let user = null
let isAdmin = false
let adminRpcError = null
let rate = { allowed: true }
let calls = []
let result = { data: null, error: null }
let referralInfo = { valid: true, label: "제시원" }
let referralInfoError = null

const mocks = {
  "server-only": {},
  "next/link": { __esModule: true, default: props => React.createElement("a", props, props.children) },
  "next/navigation": { useRouter: () => ({ replace() {}, refresh() {} }) },
  "@/lib/server/supabase-auth": {
    createAuthServerClient: async () => ({
      auth: { getUser: async () => ({ data: { user }, error: null }) },
      rpc: async () => ({ data: isAdmin, error: adminRpcError }),
    }),
  },
  "@/lib/server/supabase-admin": {
    createServerClient: () => ({
      rpc: async (name, args) => {
        calls.push({ name, args })
        if (name === "get_arte_referral_link_info") return { data: referralInfo, error: referralInfoError }
        if (name === "list_arte_referral_links") return { data: result.data ?? { success: true, links: [] }, error: result.error }
        if (name === "create_arte_referral_link" || name === "set_arte_referral_link_active") return result
        return result
      },
    }),
  },
  "@/lib/server/rate-limit": { enforceRateLimit: async () => rate },
  "@/components/auth/account-page-shell": { __esModule: true, default: props => React.createElement("main", null, props.children) },
  "@/components/auth/oauth-login-button": {
    __esModule: true,
    default: props => React.createElement("div", { "data-oauth": "yes", "data-next": props.next, "data-referral": props.referralToken ?? "" }),
  },
  "@/components/auth/apply-invite-button": {
    __esModule: true,
    default: props => React.createElement("div", { "data-apply-referral": props.token, "data-label": props.label ?? "" }),
  },
  "@/components/ui/card": {
    Card: props => React.createElement("section", props, props.children),
    CardContent: props => React.createElement("div", props, props.children),
    CardHeader: props => React.createElement("div", props, props.children),
    CardTitle: props => React.createElement("h2", props, props.children),
  },
  "@/components/ui/button": { Button: ({ asChild: _asChild, ...props }) => React.createElement("button", props, props.children) },
}

const cache = new Map()
function load(filename) {
  if (cache.has(filename)) return cache.get(filename).exports
  const module = { exports: {} }
  cache.set(filename, module)
  const source = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText
  const localRequire = createRequire(filename)
  const resolve = name => {
    if (name in mocks) return mocks[name]
    if (name.startsWith("@/")) {
      const base = path.join(root, name.slice(2))
      return load([base + ".ts", base + ".tsx"].find(existsSync))
    }
    return localRequire(name)
  }
  new Function("require", "module", "exports", source)(resolve, module, module.exports)
  return module.exports
}

const collection = load(path.join(root, "app/api/admin/referral-links/route.ts"))
const statusRoute = load(path.join(root, "app/api/admin/referral-links/[linkId]/route.ts"))
const joinPage = load(path.join(root, "app/join/[token]/page.tsx")).default

const request = (method, url, body, headers = {}) => new NextRequest(`http://localhost${url}`, {
  method, headers: { "Content-Type": "application/json", ...headers },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})
const params = linkId => ({ params: Promise.resolve({ linkId }) })
const linkId = "11111111-1111-4111-8111-111111111111"
const createdLink = { id: linkId, token: "a".repeat(64), label: "제시원", kind: "presale", maxUses: 2, usedCount: 0, isActive: true, createdAt: "2026-12-16T00:00:00Z" }

user = null
for (const [handler, method, url, body, context] of [
  [collection.GET, "GET", "/api/admin/referral-links"],
  [collection.POST, "POST", "/api/admin/referral-links", { label: "제시원" }],
  [statusRoute.PATCH, "PATCH", `/api/admin/referral-links/${linkId}`, { isActive: false }, params(linkId)],
]) {
  assert.equal((await handler(request(method, url, body), context)).status, 401)
}
user = { id: "verified-admin-id" }
assert.equal((await collection.GET(request("GET", "/api/admin/referral-links"))).status, 403)
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }))).status, 403)
assert.equal((await statusRoute.PATCH(request("PATCH", `/api/admin/referral-links/${linkId}`, { isActive: false }), params(linkId))).status, 403)
assert.equal(calls.length, 0, "Non-admins never reach referral RPCs")
adminRpcError = { code: "DOWN" }
assert.equal((await collection.GET(request("GET", "/api/admin/referral-links"))).status, 503)
adminRpcError = null
isAdmin = true

result = { data: { success: true, links: [createdLink] }, error: null }
const listed = await collection.GET(request("GET", "/api/admin/referral-links"))
assert.equal(listed.status, 200)
assert.deepEqual((await listed.json()).links, [createdLink])
assert.deepEqual(calls.at(-1), { name: "list_arte_referral_links", args: { p_admin_id: user.id } })
assert.match(listed.headers.get("Cache-Control"), /private.*no-store/)
assert.equal((await collection.GET(request("GET", "/api/admin/referral-links?all=1"))).status, 400)

assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }, { origin: "https://evil.invalid" }))).status, 403)
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "" }))).status, 400)
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원", adminId: "forged" }))).status, 400)
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원", maxUses: 0 }))).status, 400)
rate = { unavailable: true }
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }))).status, 503)
rate = { allowed: false }
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }))).status, 429)
rate = { allowed: true }

result = { data: { success: true, link: createdLink }, error: null }
const created = await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원", maxUses: 2 }))
assert.equal(created.status, 201)
assert.deepEqual(calls.at(-1), { name: "create_arte_referral_link", args: { p_admin_id: user.id, p_label: "제시원", p_max_uses: 2, p_kind: "presale" } })
await collection.POST(request("POST", "/api/admin/referral-links", { label: "지인" }))
assert.equal(calls.at(-1).args.p_max_uses, null)
assert.equal(calls.at(-1).args.p_kind, "presale")
result = { data: { success: true, link: { ...createdLink, id: "22222222-2222-4222-8222-222222222222", token: "b".repeat(64), label: "2026 부원", kind: "member", maxUses: null } }, error: null }
const memberCreated = await collection.POST(request("POST", "/api/admin/referral-links", { label: "2026 부원", kind: "member" }))
assert.equal(memberCreated.status, 201)
assert.deepEqual(calls.at(-1), { name: "create_arte_referral_link", args: { p_admin_id: user.id, p_label: "2026 부원", p_max_uses: null, p_kind: "member" } })
assert.equal((await memberCreated.json()).link.kind, "member")
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "부원", kind: "other" }))).status, 400)
result = { data: { success: false, code: "INVALID_INPUT" }, error: null }
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }))).status, 400)
result = { data: { success: false, code: "FORBIDDEN" }, error: null }
assert.equal((await collection.POST(request("POST", "/api/admin/referral-links", { label: "제시원" }))).status, 403)

assert.equal((await statusRoute.PATCH(request("PATCH", "/api/admin/referral-links/not-a-uuid", { isActive: false }), params("not-a-uuid"))).status, 404)
assert.equal((await statusRoute.PATCH(request("PATCH", `/api/admin/referral-links/${linkId}`, { isActive: false }, { "sec-fetch-site": "cross-site" }), params(linkId))).status, 403)
assert.equal((await statusRoute.PATCH(request("PATCH", `/api/admin/referral-links/${linkId}`, { isActive: false, extra: true }), params(linkId))).status, 400)
result = { data: { success: true, link: { ...createdLink, isActive: false } }, error: null }
const disabled = await statusRoute.PATCH(request("PATCH", `/api/admin/referral-links/${linkId}`, { isActive: false }), params(linkId))
assert.equal(disabled.status, 200)
assert.deepEqual(calls.at(-1), { name: "set_arte_referral_link_active", args: { p_admin_id: user.id, p_link_id: linkId, p_is_active: false } })
for (const [code, status] of [["EXHAUSTED", 409], ["NOT_FOUND", 404], ["FORBIDDEN", 403]]) {
  result = { data: { success: false, code }, error: null }
  assert.equal((await statusRoute.PATCH(request("PATCH", `/api/admin/referral-links/${linkId}`, { isActive: true }), params(linkId))).status, status)
}

user = null
referralInfo = { valid: true, label: "제시원", kind: "presale" }
let joinHtml = renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "a".repeat(64) }) }))
assert.match(joinHtml, /추천인 링크로 가입/)
assert.match(joinHtml, /제시원님의 추천으로 가입합니다/)
assert.match(joinHtml, /선예매 권한만/)
assert.match(joinHtml, /초대 코드를 등록/)
assert.match(joinHtml, /data-referral="a{64}"/)
assert.equal(calls.at(-1).name, "get_arte_referral_link_info")
referralInfo = { valid: true, label: "2026 부원", kind: "member" }
joinHtml = renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "d".repeat(64) }) }))
assert.match(joinHtml, /아르떼 부원 가입/)
assert.match(joinHtml, /2026 부원님의 초대로 부원으로 가입합니다/)
assert.match(joinHtml, /아르떼 부원으로 바로 승인/)
assert.match(joinHtml, /공연 관리 권한과 선예매 무제한 권한/)
assert.match(joinHtml, /data-referral="d{64}"/)
user = { id: "existing-account" }
referralInfo = { valid: true, label: "제시원", kind: "presale" }
joinHtml = renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "e".repeat(64) }) }))
assert.match(joinHtml, /지금 로그인한 계정이/)
assert.match(joinHtml, /선예매 권한만/)
assert.match(joinHtml, /data-apply-referral="e{64}"/)
assert.doesNotMatch(joinHtml, /data-oauth/)
referralInfo = { valid: true, label: "2026 부원", kind: "member" }
joinHtml = renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "f".repeat(64) }) }))
assert.match(joinHtml, /이미 로그인한 계정에는 부원 가입 링크를 적용할 수 없습니다/)
assert.match(joinHtml, /프로필로 이동/)
assert.doesNotMatch(joinHtml, /data-apply-referral/)
user = null
referralInfo = { valid: false, code: "EXHAUSTED" }
joinHtml = renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "b".repeat(64) }) }))
assert.match(joinHtml, /최대 가입 인원에 도달/)
assert.doesNotMatch(joinHtml, /data-oauth/)
referralInfo = { valid: false, code: "INACTIVE" }
assert.match(renderToStaticMarkup(await joinPage({ params: Promise.resolve({ token: "c".repeat(64) }) })), /비활성화된 추천인 링크/)
console.log("Referral links: admin-only create/list/toggle, CSRF/validation/rate limits, join page new/existing/exhausted/inactive states passed.")
