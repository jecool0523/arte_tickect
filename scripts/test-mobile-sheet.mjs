import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(path, "utf8")

// Vaul is the mobile bottom sheet primitive (already a dependency in package.json).
const pkg = JSON.parse(read("package.json"))
assert.ok(pkg.dependencies?.vaul, "vaul dependency is present")

const media = read("hooks/use-media-query.ts")
assert.ok(media.includes("useSyncExternalStore"))
assert.ok(media.includes("window.matchMedia(query).matches"))
assert.ok(media.includes("() => false"), "SSR fallback renders the desktop branch until hydration")

const sheet = read("components/ui/mobile-sheet.tsx")
for (const token of [
  "\"use client\"",
  "from \"vaul\"",
  "const MOBILE_QUERY = \"(max-width: 639px)\"",
  "useMediaQuery(MOBILE_QUERY)",
  "Drawer.Root",
  "Drawer.Portal",
  "Drawer.Overlay",
  "Drawer.Content",
  "Drawer.Handle",
  "Drawer.Title",
  "Drawer.Description",
  "Drawer.Close",
  "Drawer.Trigger",
  "max-h-[88dvh]",
  "rounded-t-3xl",
  "env(safe-area-inset-bottom)",
  "handleOnly",
  "Dialog.Root",
  "Dialog.Portal",
  "Dialog.Overlay",
  "Dialog.Content",
  "Dialog.Title",
  "Dialog.Description",
  "Dialog.Close",
  "Dialog.Trigger",
  "arte-modal",
  "aria-describedby",
]) assert.ok(sheet.includes(token), `mobile-sheet.tsx missing ${token}`)

// Floating popups all go through the responsive sheet; no native <dialog> remains.
const popups = [
  "components/layer-popup.tsx",
  "components/sponsorship-dialog.tsx",
  "components/home-visitor-notice.tsx",
  "components/seat-view-dialog.tsx",
]
for (const file of popups) {
  const source = read(file)
  assert.ok(source.includes("MobileSheet"), `${file} should use MobileSheet`)
  assert.ok(!source.includes("<dialog"), `${file} should not render a native dialog`)
  assert.ok(!source.includes("showModal"), `${file} should not call showModal`)
}

// The sponsorship dialog keeps its state-driven API used by the home carousel.
const sponsor = read("components/sponsorship-dialog.tsx")
assert.ok(sponsor.includes("export default function SponsorshipDialog({ open, onClose }: { open: boolean; onClose: () => void })"))
assert.ok(sponsor.includes("handleOnly"), "form sheet only drags by the handle")
assert.ok(read("components/home-feature-carousel.tsx").includes("<SponsorshipDialog open={sponsorOpen} onClose={() => setSponsorOpen(false)} />"))

// Visitor notice keeps the once-per-browser notice and splash completion logic.
const notice = read("components/home-visitor-notice.tsx")
for (const token of ["arte.home-feature-notice.v1", "animationend", "animationcancel", "localStorage.setItem(noticeKey, \"seen\")"]) {
  assert.ok(notice.includes(token), `home-visitor-notice.tsx missing ${token}`)
}

// Layer popup still exposes title/description/confirmLabel to profile guide & fan celebration.
const layer = read("components/layer-popup.tsx")
for (const token of ["title", "description", "confirmLabel", "trigger", "MobileSheet"]) assert.ok(layer.includes(token))

// Sheet motion tokens and reduced-motion guard.
const css = read("app/globals.css")
assert.ok(css.includes(".arte-sheet[data-vaul-drawer]"))
assert.ok(css.includes(".arte-sheet-overlay[data-vaul-overlay]"))
assert.match(css, /\.arte-sheet\[data-vaul-drawer\][\s\S]*animation-duration: 320ms/)
assert.match(css, /prefers-reduced-motion: reduce\)[\s\S]*\.arte-sheet\[data-vaul-drawer\][\s\S]*animation-duration: 1ms/)

console.log("Mobile popup: Vaul bottom sheet, desktop dialog fallback and all four popups passed.")
