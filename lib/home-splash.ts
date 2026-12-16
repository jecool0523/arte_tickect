const KEY = "arte:home-splash:v1"
const claimedInMemory = new Set<string>()

// Splash visibility is a per-tab-presentation preference, not account data or authority.
export function claimHomeSplash(storage?: Pick<Storage, "getItem" | "setItem"> | null) {
  if (claimedInMemory.has(KEY)) return false
  try {
    if (storage?.getItem(KEY) === "seen") return false
  } catch {
    // Storage may be blocked; still show the intro once during this page runtime.
  }
  try {
    storage?.setItem(KEY, "seen")
  } catch {
    // Storage may be blocked; memory still suppresses repeats in this runtime.
  }
  claimedInMemory.add(KEY)
  return true
}
