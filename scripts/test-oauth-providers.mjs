import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url), ts = require("typescript")
const React = require("react"), { renderToStaticMarkup } = require("react-dom/server")
const calls = []
let oauthError = null
const mocks = {
  "@/lib/supabase": { getSupabaseBrowserClient: () => ({ auth: { signInWithOAuth: async (args) => { calls.push(args); return { error: oauthError } } } }) },
  "@/components/ui/button": { Button: (props) => React.createElement("button", props) },
}
function load(file) {
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  new Function("require", "module", "exports", source)((name) => mocks[name] ?? require(name), module, module.exports)
  return module.exports
}
const Button = load("components/auth/oauth-login-button.tsx").default
const html = renderToStaticMarkup(React.createElement(Button, { next: "/performances/rent/booking" }))
assert.match(html, /Google로 계속하기/)
assert.doesNotMatch(html, /카카오로 계속하기/, "Kakao sign-in is no longer offered")
assert.doesNotMatch(html, /이메일/, "No email/password login")
const source = readFileSync("components/auth/oauth-login-button.tsx", "utf8")
assert.match(source, /provider: "google"/)
assert.doesNotMatch(source, /kakao/i, "No Kakao OAuth initiation")
assert.match(source, /new URL\("\/auth\/callback", window\.location\.origin\)/, "Google returns through the PKCE callback")
assert.match(source, /safeNextPath\(next\)/, "Next path is sanitised")
const profile = readFileSync("app/profile/page.tsx", "utf8")
assert.match(profile, /user\.email \?\?/, "Kakao accounts without an email still render")
assert.doesNotMatch(profile, /get_user_email_status|ResendConfirmation/, "Email-confirmation UI removed with email signup")
console.log("OAuth providers: Google-only sign-in, PKCE callback, sanitised next path and email-less accounts passed.")
