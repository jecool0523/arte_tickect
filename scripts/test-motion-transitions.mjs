import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (path) => readFileSync(path, "utf8")

// transitions.dev recipes adapted in globals.css: tokens, keyframes, state hooks, reduced-motion guards.
const css = read("app/globals.css")
assert.ok(css.includes("Motion recipes adapted from transitions.dev"))
for (const token of [
  "--tabs-dur: 250ms",
  "--tabs-ease: cubic-bezier(0.22, 1, 0.36, 1)",
  "--toast-open: 350ms",
  "--toast-close: 250ms",
  "--toast-distance: 16px",
  "--toast-blur: 2px",
  "--toast-scale: 0.97",
  "--shake-distance: 6px",
  "--shake-overshoot: 4px",
  "--shake-dur-a: 80ms",
  "--shake-dur-b: 60ms",
  "--acc-expand: 250ms",
  "--acc-collapse: 250ms",
  "--acc-chevron: 250ms",
  "--pulse-dur: 1000ms",
  "--pulse-min: 0.5",
]) assert.ok(css.includes(token), `globals.css missing token ${token}`)

for (const rule of [
  ".arte-tabs.is-ready .arte-tabs-pill",
  ".arte-tab",
  ".arte-toast[data-state=\"open\"]",
  ".arte-toast[data-state=\"closed\"]",
  "@keyframes arte-toast-open",
  "@keyframes arte-toast-close",
  "@keyframes arte-error-shake",
  "28.57%",
  "57.14%",
  "78.57%",
  ".arte-acc-panel",
  ".arte-acc-panel-inner",
  ".arte-acc-chevron",
  ".arte-acc[data-open=\"true\"] .arte-acc-panel",
  ".arte-skeleton > *",
  "@keyframes arte-skeleton-pulse",
]) assert.ok(css.includes(rule), `globals.css missing ${rule}`)
assert.ok((css.match(/prefers-reduced-motion: reduce/g) ?? []).length >= 7, "reduced-motion guards are preserved")

// Tabs sliding on the show detail tabs.
const detail = read("components/musical-detail.tsx")
for (const token of [
  "arte-tabs",
  "arte-tabs-pill",
  "ResizeObserver",
  "placeTabsPillRef.current()",
  "bar.classList.add(\"is-ready\")",
  "aria-selected={activeTabKey === tab}",
  "role=\"tablist\"",
]) assert.ok(detail.includes(token), `musical-detail.tsx missing ${token}`)
assert.ok(detail.indexOf("placeTabsPill()") < detail.indexOf("ResizeObserver"), "first measure runs before the observer")

// Toast open/close recipe wired to the shadcn/Radix toast root.
const toast = read("components/ui/toast.tsx")
assert.ok(toast.includes("arte-toast"))
assert.ok(toast.includes("rounded-2xl"))
assert.ok(toast.includes("data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)]"), "swipe dismissal stays wired")
assert.ok(!toast.includes("data-[state=open]:animate-in"), "old tailwindcss-animate classes are replaced")

// Error state shake on inline validation / action errors.
const shakeFiles = [
  "components/auth/invite-code-card.tsx",
  "components/auth/apply-invite-button.tsx",
  "components/auth/support-inquiries.tsx",
  "components/auth/arte-membership-card.tsx",
  "components/auth/oauth-login-button.tsx",
  "components/auth/login-card.tsx",
  "components/auth/logout-button.tsx",
  "components/auth/reservation-actions.tsx",
  "components/auth/profile-form.tsx",
  "components/sponsorship-dialog.tsx",
]
for (const file of shakeFiles) assert.ok(read(file).includes("arte-error-shake"), `${file} missing error shake`)

// Accordion expand on the fan experience guide.
const fanCard = read("components/auth/fan-experience-card.tsx")
for (const token of ["arte-acc", "arte-acc-panel", "arte-acc-panel-inner", "arte-acc-chevron", "aria-expanded={guideOpen}", "data-open={guideOpen}"]) {
  assert.ok(fanCard.includes(token), `fan-experience-card.tsx missing ${token}`)
}
assert.ok(!fanCard.includes("<details"), "guide uses the accordion recipe instead of <details>")

// Skeleton pulse on route loading placeholders.
const loading = read("components/page-loading.tsx")
assert.ok(loading.includes("arte-skeleton"))
assert.ok(!loading.includes("motion-safe:animate-pulse"))

console.log("Motion transitions: tabs sliding, toast open/close, error shake, accordion and skeleton recipes passed.")
