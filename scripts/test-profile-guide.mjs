import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
const require = createRequire(import.meta.url)
const ts = require("typescript")
const compiled = ts.transpileModule(readFileSync("lib/profile-guide.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
function model() {
  const module = { exports: {} }
  new Function("module", "exports", compiled)(module, module.exports)
  return module.exports
}
const values = new Map()
const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
let guide = model()
assert.equal(guide.shouldShowProfileGuide(storage), true)
guide.dismissProfileGuide(storage)
assert.equal(guide.shouldShowProfileGuide(storage), false)
assert.equal(model().shouldShowProfileGuide(storage), false, "Dismissal survives reload")
assert.equal(model().shouldShowProfileGuide(null), true)
const blocked = { getItem() { throw new Error("Blocked") }, setItem() { throw new Error("Blocked") } }
guide = model()
assert.equal(guide.shouldShowProfileGuide(blocked), true)
assert.doesNotThrow(() => guide.dismissProfileGuide(blocked))
assert.equal(guide.shouldShowProfileGuide(blocked), false, "Blocked storage still suppresses during this session")
const page = readFileSync("app/profile/page.tsx", "utf8")
assert.equal((page.match(/<ProfileGuide \/>/g) ?? []).length, 3, "All three profile states include the guide")
const popup = readFileSync("components/layer-popup.tsx", "utf8")
assert.match(popup, /import MobileSheet from "@\/components\/ui\/mobile-sheet"/)
assert.ok(popup.includes("<MobileSheet"))
const sheet = readFileSync("components/ui/mobile-sheet.tsx", "utf8")
for (const primitive of ["Dialog.Root", "Dialog.Portal", "Dialog.Overlay", "Dialog.Content", "Dialog.Title", "Dialog.Description", "Dialog.Close", "Dialog.Trigger"]) assert.ok(sheet.includes(primitive), `desktop dialog primitive ${primitive}`)
for (const primitive of ["Drawer.Root", "Drawer.Portal", "Drawer.Overlay", "Drawer.Content", "Drawer.Title", "Drawer.Description", "Drawer.Close", "Drawer.Trigger", "Drawer.Handle"]) assert.ok(sheet.includes(primitive), `mobile sheet primitive ${primitive}`)
console.log("Profile guide first visit, persistent dismissal, blocked storage fallback and all profile states passed.")
