import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { test } from "node:test"

const require = createRequire(import.meta.url)
const ts = require("typescript")
function load(file, mocks = {}) {
  const module = { exports: {} }
  const source = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText
  new Function("require", "module", "exports", source)(name => mocks[name] ?? require(name), module, module.exports)
  return module.exports
}

test("home restores the full-screen logo intro while respecting reduced motion", () => {
  const home = readFileSync("components/home-screen.tsx", "utf8")
  const intro = readFileSync("components/home-intro.tsx", "utf8")
  const css = readFileSync("components/home-screen.module.css", "utf8")
  assert.match(home, /<HomeIntro\s*\/>\s*<header/, "The intro is separate from the header logo")
  assert.match(intro, /claimHomeSplash\(browserSessionStorage\(\)\) \? "show" : "skip"/)
  assert.match(intro, /intro === "show" && <HomeSplash\s*\/>/)
  assert.match(css, /\.splash\s*\{\s*display:\s*none/)
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)[\s\S]*position:\s*fixed/)
  assert.match(css, /@keyframes draw-logo/)
  assert.doesNotMatch(css, /:focus-within\s*>\s*\.splash\s*\{[^}]*display:\s*none/, "Moving focus into or out of the notice must not reset the CSS animation")
  assert.match(css, /@keyframes splash-exit[\s\S]*visibility:\s*hidden/)
})

test("catalog thumbnails and detail/cast assets are lightweight webp files", () => {
  const { getPosterThumbnail, getPosterHero, getCastThumbnail } = load("lib/poster-thumbnail.ts")
  for (const dir of ["toc-toc", "Rent", "dead-poets-society"]) {
    const original = `/${dir}/${{ "toc-toc": "poster.png", Rent: "rent-poster.png", "dead-poets-society": "new-poster.png" }[dir]}`
    const thumbnail = getPosterThumbnail(original)
    assert.ok(thumbnail.endsWith(".webp"))
    const image = readFileSync(`public${thumbnail}`)
    assert.equal(image.toString("ascii", 8, 12), "WEBP")
    assert.ok(image.length < readFileSync(`public${original}`).length / 10)
    const hero = getPosterHero(original)
    assert.ok(hero.endsWith(".webp"))
    const heroImage = readFileSync(`public${hero}`)
    assert.equal(heroImage.toString("ascii", 8, 12), "WEBP")
    assert.ok(heroImage.length < readFileSync(`public${original}`).length / 10)
  }
  const source = readFileSync("data/musicals.ts", "utf8")
  const castPaths = [...source.matchAll(/image:\s*"(\/[^"]+)"/g)].map(match => match[1])
  assert.ok(castPaths.length >= 20)
  for (const path of castPaths) {
    const thumb = getCastThumbnail(path)
    assert.notEqual(thumb, path)
    const image = readFileSync(`public${thumb}`)
    assert.equal(image.toString("ascii", 8, 12), "WEBP")
    assert.ok(image.length < readFileSync(`public${path}`).length / 10, `${path} thumbnail is small`)
  }
  const jekyllCastSql = readFileSync("database/changes/jekyll-and-hyde-cast-photos.sql", "utf8")
  const jekyllCastImages = [...new Set([...jekyllCastSql.matchAll(/\/jekyll-and-hyde\/cast\/[a-z0-9-]+\.webp/g)].map((match) => match[0]))]
  assert.equal(jekyllCastImages.length, 9)
  for (const path of jekyllCastImages) {
    const thumb = getCastThumbnail(path)
    assert.notEqual(thumb, path)
    const image = readFileSync(`public${thumb}`)
    assert.equal(image.toString("ascii", 8, 12), "WEBP")
    assert.ok(image.length < 20_000, `${path} jekyll thumbnail is small`)
    assert.ok(image.length < readFileSync(`public${path}`).length / 5, `${path} jekyll thumbnail is smaller than original`)
  }
  const custom = "https://example.test/latest-poster.png"
  assert.equal(getPosterThumbnail(custom), custom)
  assert.equal(getPosterHero(custom), custom)
  assert.equal(getCastThumbnail(custom), custom)
})

function harness() {
  const pending = []
  const defaults = [{ id: "rent", title: "Default" }]
  let now = 123000, reads = 0, response, signal
  const live = load("lib/server/performances.ts", {
    "server-only": {}, "next/cache": { unstable_cache: fn => fn, revalidateTag() {} },
    "next/server": { after: task => pending.push(task) },
    "@/data/musicals": { getAllMusicals: () => defaults },
    "@/lib/musical-config": load("lib/musical-config.ts"),
    "@/lib/performance-settings": { performanceDetailsSchema: { safeParse: data => ({ success: Boolean(data), data }) } },
    "@/lib/server/supabase-admin": { createServerClient: () => ({ from(table) {
      assert.equal(table, "performance_settings")
      return { select(columns) {
        assert.equal(columns, "musical_id, details, cast_members")
        return { abortSignal(value) { signal = value; return this }, then(resolve, reject) { reads++; return response().then(resolve, reject) } }
      } }
    } }) },
  })
  return { live, pending, get reads() { return reads }, get signal() { return signal }, tick: ms => now += ms, now: () => now, resolve: fn => { response = fn } }
}

test("public catalog renders immediately, refreshes once, and keeps last good data across failures", async () => {
  const h = harness(), originalNow = Date.now, originalError = console.error
  Date.now = h.now
  console.error = () => {}
  try {
    h.resolve(async () => ({ data: [{ musical_id: "rent", details: { title: "Published" } }] }))
    assert.equal(h.live.getPublicMusicals()[0].title, "Default")
    assert.equal(h.live.getPublicMusical("rent").title, "Default")
    assert.equal(h.reads, 0)
    assert.equal(h.pending.length, 1)
    await h.pending.shift()()
    assert.ok(h.signal instanceof AbortSignal)
    assert.equal(h.live.getPublicMusical("rent").title, "Published")
    assert.equal(h.pending.length, 0)
    h.tick(60001)
    h.resolve(async () => ({ error: new Error("offline") }))
    assert.equal(h.live.getPublicMusical("rent").title, "Published")
    await h.pending.shift()()
    assert.equal(h.live.getPublicMusical("rent").title, "Published")
    assert.equal(h.pending.length, 0)
    h.tick(10001)
    h.resolve(async () => ({ data: [{ musical_id: "rent", details: { title: "Recovered" } }] }))
    h.live.getPublicMusicals()
    await h.pending.shift()()
    assert.equal(h.live.getPublicMusical("rent").title, "Recovered")
  } finally { Date.now = originalNow; console.error = originalError }
})

test("Jekyll and Hyde is not bundled as a fallback performance", () => {
  const { getMusicalById } = load("data/musicals.ts")
  assert.equal(getMusicalById("jekyll-and-hyde"), null)
})

test("home splash is claimed only once per browser session", () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
  let splash = load("lib/home-splash.ts")
  assert.equal(splash.claimHomeSplash(storage), true)
  assert.equal(splash.claimHomeSplash(storage), false)
  assert.equal(load("lib/home-splash.ts").claimHomeSplash(storage), false, "Reload within the same tab skips the intro")
  const blocked = { getItem() { throw new Error("Blocked") }, setItem() { throw new Error("Blocked") } }
  splash = load("lib/home-splash.ts")
  assert.equal(splash.claimHomeSplash(blocked), true)
  assert.equal(splash.claimHomeSplash(blocked), false, "Blocked storage still suppresses repeats in this runtime")
  splash = load("lib/home-splash.ts")
  assert.equal(splash.claimHomeSplash(null), true)
  assert.equal(splash.claimHomeSplash(null), false)
})

test("cold public pages load database-only performances and coalesce the first reads", async () => {
  const h = harness()
  h.resolve(async () => ({ data: [{ musical_id: "jekyll-and-hyde", details: { title: "DB 공연" }, cast_members: [{ name: "이야기꾼", actor: "조경윤" }, { name: "로우저", actor: "곽승현", intro: "실패한 음악가" }] }] }))
  const [list, detail] = await Promise.all([h.live.getPublishedMusicals(), h.live.getPublishedMusical("jekyll-and-hyde")])
  assert.equal(list[0].title, "DB 공연")
  assert.equal(detail.title, "DB 공연")
  assert.deepEqual(detail.cast, [
    { name: "이야기꾼", actor: "조경윤", intro: "" },
    { name: "로우저", actor: "곽승현", intro: "실패한 음악가" },
  ])
  assert.deepEqual(detail.seatGrades, [])
  assert.equal(h.reads, 1)
})

test("explicit invalidation schedules a fresh public read", async () => {
  const h = harness()
  h.resolve(async () => ({ data: [] }))
  h.live.getPublicMusicals()
  await h.pending.shift()()
  h.live.invalidatePerformanceSettings()
  h.live.getPublicMusicals()
  assert.equal(h.pending.length, 1)
  await h.pending.shift()()
  assert.equal(h.reads, 2)
})
