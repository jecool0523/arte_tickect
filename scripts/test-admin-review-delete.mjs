import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url), ts = require("typescript"), { NextRequest } = require("next/server")
let user = { id:"verified-admin" }, isAdmin = true, adminError = null, rate = { allowed:true }
let calls = [], result = { success:true, reviewId:7 }, rpcError = null
const mocks = {
  "server-only":{},
  "@/lib/server/supabase-auth":{ createAuthServerClient:async () => ({ auth:{ getUser:async () => ({ data:{user},error:null }) },rpc:async () => ({data:isAdmin,error:adminError}) }) },
  "@/lib/server/supabase-admin":{ createServerClient:() => ({rpc:async (name,args) => {calls.push({name,args});return {data:result,error:rpcError}}}) },
  "@/lib/server/rate-limit":{ enforceRateLimit:async () => rate },
}
function load(file) {
  const module={exports:{}}
  const source=ts.transpileModule(readFileSync(file,"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText
  new Function("require","module","exports",source)(name => mocks[name] ?? (name.startsWith("@/") ? load(name.slice(2)+".ts") : require(name)),module,module.exports)
  return module.exports
}
const route=load("app/api/admin/reviews/route.ts")
const del=(body,headers={}) => route.DELETE(new NextRequest("http://localhost/api/admin/reviews",{method:"DELETE",headers:{"Content-Type":"application/json",...headers},body:JSON.stringify(body)}))
user=null; assert.equal((await del({reviewId:7})).status,401); user={id:"verified-admin"}
isAdmin=false; assert.equal((await del({reviewId:7})).status,403); isAdmin=true
adminError={}; assert.equal((await del({reviewId:7})).status,503); adminError=null
assert.equal(calls.length,0,"No RPC before session and admin checks")
assert.equal((await del({reviewId:7},{Origin:"https://evil.invalid"})).status,403)
assert.equal((await del({reviewId:7},{"Sec-Fetch-Site":"cross-site"})).status,403)
for (const body of [{reviewId:0},{reviewId:-1},{reviewId:1.5},{reviewId:"7"},{reviewId:7,adminId:"forged"},{}])
  assert.equal((await del(body)).status,400)
assert.equal(calls.length,0)
rate={unavailable:true}; assert.equal((await del({reviewId:7})).status,503); rate={allowed:false}; assert.equal((await del({reviewId:7})).status,429); rate={allowed:true}
const ok=await del({reviewId:7})
assert.equal(ok.status,200); assert.match(ok.headers.get("Cache-Control"),/private.*no-store/)
assert.deepEqual(calls.pop(),{name:"admin_delete_review",args:{p_admin_id:"verified-admin",p_review_id:7}})
result={success:false,code:"FORBIDDEN"}; assert.equal((await del({reviewId:7})).status,403)
result={success:false,code:"NOT_FOUND"}; assert.equal((await del({reviewId:7})).status,404)
result=null; rpcError={code:"PGRST202"}; assert.equal((await del({reviewId:7})).status,503)
assert.equal((await route.GET()).status,405)
const sql=readFileSync("database/changes/admin-review-deletion.sql","utf8")
assert.match(sql,/is_admin for share/); assert.match(sql,/revoke all on function public\.admin_delete_review\(uuid, bigint\) from public, anon, authenticated/)
assert.match(sql,/grant execute on function public\.admin_delete_review\(uuid, bigint\) to service_role/)
console.log("Admin review deletion: session, DB admin recheck, origin, input, rate limit and RPC contract passed.")
