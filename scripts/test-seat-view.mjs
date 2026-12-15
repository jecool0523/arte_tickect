import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import test from "node:test"
import ts from "typescript"

const require = createRequire(import.meta.url)
const cache = new Map()
function load(name) {
  if (cache.has(name)) return cache.get(name)
  const file = join(process.cwd(), `${name}.ts`)
  if (!existsSync(file)) return {}
  const module = { exports: {} }
  const code = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText
  new Function("require", "module", "exports", code)(
    id => id.startsWith("@/") ? load(id.slice(2)) : require(id), module, module.exports,
  )
  cache.set(name, module.exports)
  return module.exports
}

const { defineSeatViews, getSeatView, resolveSeatView } = load("lib/seat-view")
const exact = "F1-VIP-R01-C06", near = "F1-VIP-R02-C06", unmapped = "F1-VIP-R03-C06"
const photos = [exact, near].map(seatId => ({ seatId, date: "2026-12-14", alt: "무대 정면", observations: ["난간 가림 확인"] }))
const fixture = { performanceId: "rent", version: "test-only-v1", venue: "테스트 객석", setup: "테스트 배치", photos, references: [{ seatId: near, photoSeatId: exact }] }

test("exact photo takes precedence over an assigned reference", () => {
  assert.equal(typeof resolveSeatView, "function", "Seat view resolver is not implemented")
  const layout = defineSeatViews([fixture])[0]
  assert.equal(resolveSeatView(layout, near).kind, "exact")
  assert.equal(resolveSeatView(layout, near).photo.seatId, near)
})

test("only an explicitly reviewed nearby seat gets a reference; missing seats have no guessed image", () => {
  const layout = defineSeatViews([{ ...fixture, photos: [photos[0]] }])[0]
  assert.deepEqual(resolveSeatView(layout, near), { kind: "reference", photo: photos[0] })
  assert.deepEqual(resolveSeatView(layout, unmapped), { kind: "missing" })
  assert.deepEqual(resolveSeatView(layout, "F1-VIP-R99-C06"), { kind: "missing" })
})

test("invalid, duplicate, missing-source and cross-boundary mappings are rejected", () => {
  for (const seatId of ["F1-VIP-R01-L06", "F1-R-R01-C06", "F2-S-R01-C06", "F1-VIP-R99-C06"]) {
    assert.throws(() => defineSeatViews([{ ...fixture, references: [{ seatId, photoSeatId: exact }] }]))
  }
  assert.throws(() => defineSeatViews([{ ...fixture, references: [{ seatId: near, photoSeatId: unmapped }] }]))
  assert.throws(() => defineSeatViews([{ ...fixture, photos: [photos[0], photos[0]] }]))
  assert.throws(() => defineSeatViews([fixture, { ...fixture, version: "another-v1" }]))
})

test("lookup never uses another performance or venue, and checked-in photos exist", () => {
  const layouts = defineSeatViews([fixture])
  assert.equal(getSeatView("rent", fixture.venue, layouts)?.version, fixture.version)
  assert.equal(getSeatView("toctoc", fixture.venue, layouts), undefined)
  assert.equal(getSeatView("rent", "다른 공연장", layouts), undefined)
  assert.equal(getSeatView("not-a-performance", fixture.venue), undefined)
  const { seatViews } = load("data/seat-views")
  const { getMusicalById } = load("data/musicals")
  const { getSeatViewImagePath } = load("lib/seat-view")
  for (const layout of seatViews) {
    assert.ok(getMusicalById(layout.performanceId), `Unknown performance ${layout.performanceId}`)
    for (const photo of layout.photos) {
      for (const size of ["preview", "full"]) {
        assert.ok(existsSync(join("public", getSeatViewImagePath(layout, photo, size))), `Missing ${size} image for ${photo.seatId}`)
      }
    }
  }
})
