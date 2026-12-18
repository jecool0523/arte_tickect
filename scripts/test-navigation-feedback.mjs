import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(path, "utf8")

// Root layout mounts the global pending feedback.
const layout = read("app/layout.tsx")
assert.match(layout, /import NavigationFeedback from "@\/components\/navigation-feedback"/)
assert.match(layout, /<NavigationFeedback \/>/)

// Global handler marks only explicit navigation triggers, ignores modifiers/external/same-URL
// clicks, blocks repeat clicks while pending, and clears on route change/timeout.
const feedback = read("components/navigation-feedback.tsx")
for (const token of [
  'usePathname()',
  'clearNavigationFeedback()',
  'document.addEventListener("click", handleClick, true)',
  'closest<HTMLElement>(`[${NAV_TRIGGER_ATTR}]`)',
  'target.getAttribute("aria-disabled") === "true"',
  'event.metaKey || event.ctrlKey || event.shiftKey || event.altKey',
  'target instanceof HTMLAnchorElement',
  'url.origin !== window.location.origin',
  'markNavigationPending(target)',
  'SAFETY_TIMEOUT_MS = 12000',
]) assert.ok(feedback.includes(token), `navigation-feedback.tsx missing ${token}`)

const helper = read("lib/navigation-feedback.ts")
assert.match(helper, /NAV_TRIGGER_ATTR = "data-nav-trigger"/)
assert.match(helper, /--nav-ripple-width/)
assert.match(helper, /aria-busy/)
assert.match(helper, /export function clearNavigationFeedback/)

// CSS: darken + text hidden + ripple shimmer, with reduced-motion fallback.
const css = read("app/globals.css")
for (const token of [
  "[data-nav-pending]",
  "brightness(0.9)",
  "-webkit-text-fill-color: transparent",
  "[data-nav-pending] > *",
  "[data-nav-pending]::before",
  "[data-nav-pending]::after",
  "arte-nav-ripple",
  "[data-nav-pending]::after",
]) assert.ok(css.includes(token), `globals.css missing ${token}`)
assert.ok(css.includes("prefers-reduced-motion: reduce") && css.includes("animation: none"))

// Key navigation buttons/links opt in explicitly.
const triggerFiles = [
  "components/musical-detail.tsx",
  "components/booking-route-page.tsx",
  "components/booking-form.tsx",
  "components/seat-selection-window.tsx",
  "components/booking-complete-route-page.tsx",
  "components/auth/reservation-actions.tsx",
  "components/auth/arte-membership-card.tsx",
  "components/auth/support-inquiries.tsx",
  "components/home-screen.tsx",
  "components/ticket-share-error.tsx",
  "app/not-found.tsx",
  "app/join/[token]/page.tsx",
  "app/profile/bookings/page.tsx",
  "app/profile/page.tsx",
  "app/error.tsx",
]
let triggers = 0
for (const file of triggerFiles) {
  const count = (read(file).match(/data-nav-trigger=""/g) ?? []).length
  assert.ok(count > 0, `${file} should mark its navigation buttons`)
  triggers += count
}
assert.ok(triggers >= 22, `expected at least 22 navigation triggers, found ${triggers}`)

// Seat selection can reject confirmation after the click; clear the pending state then.
const seatRoute = read("components/seat-selection-route-page.tsx")
assert.match(seatRoute, /import \{ clearNavigationFeedback \} from "@\/lib\/navigation-feedback"/)
assert.ok((seatRoute.match(/clearNavigationFeedback\(\)/g) ?? []).length >= 2)

// Shared buttons still darken slightly on press even before navigation starts.
assert.match(read("components/ui/button.tsx"), /active:brightness-95/)

console.log(`Navigation feedback: global pending handler, CSS ripple, ${triggers} triggers and cancel path passed.`)
