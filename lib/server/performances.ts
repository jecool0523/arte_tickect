import "server-only"
import { revalidateTag, unstable_cache } from "next/cache"
import { after } from "next/server"
import type { MusicalInfo } from "@/types/musical"
import { getAllMusicals } from "@/data/musicals"
import { createServerClient } from "@/lib/server/supabase-admin"
import { performanceDetailsSchema } from "@/lib/performance-settings"

const settingsTag = "arte-public-performance-settings"

async function readPerformanceSettings(signal?: AbortSignal) {
  // Only public presentation data: never cache accounts, permissions or inventory.
  const query = createServerClient().from("performance_settings").select("musical_id, details")
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw new Error("Performance settings unavailable")
  return data
}

const getCachedPerformanceSettings = unstable_cache(
  readPerformanceSettings,
  [settingsTag, process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""],
  { revalidate: 60, tags: [settingsTag] },
)

// This snapshot is per server instance. A cold instance has the checked-in catalog.
let publicSnapshot: MusicalInfo[] | undefined
let publicRefreshAt = 0
let publicRefreshScheduled = false
let publicRefresh: Promise<void> | undefined
let publicGeneration = 0

export function invalidatePerformanceSettings() {
  revalidateTag(settingsTag)
  publicGeneration++
  publicRefreshAt = 0
}

function applyPerformanceSettings(defaults: MusicalInfo[], data: Awaited<ReturnType<typeof readPerformanceSettings>>) {
  const byId = new Map(data?.map((row) => [row.musical_id, row.details]))
  const seeded = defaults.map((musical) => {
    const parsed = performanceDetailsSchema.safeParse(byId.get(musical.id))
    byId.delete(musical.id)
    return parsed.success ? { ...musical, ...parsed.data } : musical
  })
  // A catalog-only performance exists only when its database row exists.
  const published: MusicalInfo[] = []
  for (const [id, details] of byId) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) continue
    const parsed = performanceDetailsSchema.safeParse(details)
    if (parsed.success) published.push({ id, ...parsed.data, cast: [], highlights: [], seatGrades: [] })
  }
  return [...published, ...seeded]
}

function refreshPublicCatalog() {
  if (publicRefresh) return publicRefresh
  const generation = publicGeneration
  publicRefresh = Promise.resolve().then(async () => {
    try {
      const data = await readPerformanceSettings(AbortSignal.timeout(1500))
      if (generation !== publicGeneration) return
      publicSnapshot = applyPerformanceSettings(getAllMusicals(), data)
      publicRefreshAt = Date.now() + 60_000
    } catch {
      // Keep the last good snapshot, and avoid hammering an unavailable database.
      if (generation === publicGeneration) publicRefreshAt = Date.now() + 10_000
      console.error("Public performance refresh unavailable")
    } finally {
      publicRefresh = undefined
      publicRefreshScheduled = false
    }
  })
  return publicRefresh
}

export function getPublicMusicals() {
  if (!publicRefreshScheduled && !publicRefresh && Date.now() >= publicRefreshAt) {
    publicRefreshScheduled = true
    after(refreshPublicCatalog)
  }
  return publicSnapshot ?? getAllMusicals()
}

export function getPublicMusical(id: string) {
  return getPublicMusicals().find((musical) => musical.id === id) ?? null
}

export async function getPublishedMusicals() {
  // The first response needs DB-only performances; subsequent responses use the snapshot.
  if (!publicSnapshot && Date.now() >= publicRefreshAt) await refreshPublicCatalog()
  return getPublicMusicals()
}

export async function getPublishedMusical(id: string) {
  return (await getPublishedMusicals()).find((musical) => musical.id === id) ?? null
}

export async function getLiveMusicals(strict = false) {
  const defaults = getAllMusicals()
  try {
    // Admin reads bypass the presentation cache; booking callers keep their existing path.
    const data = await (strict ? readPerformanceSettings() : getCachedPerformanceSettings())
    return applyPerformanceSettings(defaults, data)
  } catch { console.error("Performance settings unavailable"); if (strict) throw new Error("Performance settings unavailable"); return defaults }
}
export async function getLiveMusical(id: string) {
  return (await getLiveMusicals()).find((musical) => musical.id === id) ?? null
}