import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const ts = require("typescript")

let user = { id: "verified-user" }
let today = "2026-10-10"
let level = "새싹 팬"
let effect
const calls = []
const stateHistory = []
const levelStorage = new Map()
const listeners = new Map()
let intervalCallback
let visible = true
let visitedToday = true
let responseOk = true
let responseGate
const react = {
  createContext: value => ({ Provider: "Provider", value }),
  useContext: context => context.value,
  useEffect: (callback, deps) => { effect = { callback, deps } },
  useState: value => [value, next => { const updated = typeof next === "function" ? next(value) : next; value = updated; stateHistory.push(updated) }],
}
const fanLibModule = { exports: {} }
const fanLibSource = ts.transpileModule(readFileSync("lib/fan-experience.ts", "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText
new Function("require", "module", "exports", fanLibSource)(require, fanLibModule, fanLibModule.exports)
const mocks = {
  react,
  "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
  "@/components/auth/auth-provider": { useAuth: () => ({ user }) },
  "@/components/auth/fan-level-up-celebration": { default: "FanLevelUpCelebration" },
  "@/lib/fan-experience": { ...fanLibModule.exports, koreaVisitDate: () => today },
}
const module = { exports: {} }
const source = ts.transpileModule(readFileSync("components/auth/fan-experience-provider.tsx", "utf8"), { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
} }).outputText
new Function("require", "module", "exports", "document", "window", "fetch", source)(
  name => mocks[name] ?? require(name), module, module.exports,
  { get visibilityState() { return visible ? "visible" : "hidden" }, addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name) },
  { addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name), setInterval: fn => { intervalCallback = fn; return 1 }, clearInterval: () => {},
    localStorage: { getItem: key => levelStorage.get(key) ?? null, setItem: (key, value) => levelStorage.set(key, value) } },
  async (_url, options) => {
    calls.push(options)
    if (responseGate) await responseGate
    return { ok: responseOk, json: async () => ({ experience: { visitDate: today, visitedToday, totalXp: 10, level } }) }
  },
)
module.exports.FanExperienceProvider({ children: null })
assert.deepEqual(effect.deps, ["verified-user"], "Route changes cannot restart the provider")
const cleanup = effect.callback()
const flush = async () => { await Promise.resolve(); await new Promise(setImmediate) }
await flush()
assert.equal(calls.length, 1)
assert.equal(calls[0].method, "POST", "A signed-in visit is recorded once")
assert.equal(calls[0].body, "{}")
assert.equal(levelStorage.get("arte-fan-level:verified-user"), "새싹 팬", "The baseline level is remembered without showing a celebration")

await listeners.get("arte-fan-activity-changed")()
await flush()
assert.equal(calls.length, 2)
assert.equal(calls[1].method, "GET", "Review and booking changes refresh totals without recording another visit")

level = "단골 팬"
await listeners.get("visibilitychange")()
await flush()
assert.equal(calls.length, 3)
assert.equal(calls[2].method, "GET", "Returning to the tab refreshes activity without awarding another visit")
assert.equal(levelStorage.get("arte-fan-level:verified-user"), "단골 팬")
assert.ok(stateHistory.some(value => value && value.previousLevel === "새싹 팬" && value.level === "단골 팬"), "A risen level opens the celebration state")

today = "2026-10-11"
intervalCallback()
await flush()
assert.equal(calls.length, 4)
assert.equal(calls[3].method, "POST", "A new Korea calendar date records one new visit")
intervalCallback()
await flush()
assert.equal(calls.length, 4, "The minute timer does not repeat same-day API calls")

visitedToday = false
listeners.get("pageshow")({ persisted: true })
await flush()
assert.equal(calls.at(-1).method, "GET", "A restored page checks current activity")
intervalCallback()
await flush()
assert.equal(calls.at(-1).method, "POST", "A reported date does not prove a visit was recorded")
responseOk = false
intervalCallback()
await flush()
const failed = calls.length
visible = false
listeners.get("online")()
await flush()
assert.equal(calls.length, failed, "Hidden pages do not record a visit")
visible = true
visitedToday = true
responseOk = true
listeners.get("online")()
await flush()
assert.equal(calls.length, failed + 1, "Connectivity recovery retries without waiting for the timer")
assert.equal(calls.at(-1).method, "POST")

let releaseResponse
responseGate = new Promise(resolve => { releaseResponse = resolve })
listeners.get("visibilitychange")()
listeners.get("arte-fan-activity-changed")()
listeners.get("arte-fan-activity-changed")()
assert.equal(calls.length, failed + 2, "Only one request runs at a time")
responseGate = undefined
releaseResponse()
await flush()
assert.equal(calls.length, failed + 3, "Refreshes received in flight coalesce into one follow-up")
cleanup()
assert.equal(listeners.size, 0)
assert.equal(calls.at(-1).signal.aborted, true)

// A same-day remount reuses the cached visit snapshot instead of calling the API again.
const callsBeforeRemount = calls.length
const stateBeforeRemount = stateHistory.length
module.exports.FanExperienceProvider({ children: null })
const cleanupRemount = effect.callback()
await flush()
assert.equal(calls.length, callsBeforeRemount, "A same-day reload does not POST or GET again")
assert.ok(stateHistory.slice(stateBeforeRemount).some(value => value?.experience?.level === level), "Cached experience renders immediately")
cleanupRemount()
console.log("Fan experience provider: daily recording, incomplete and failed writes, visibility, recovery, same-day cache reuse and cleanup passed.")
