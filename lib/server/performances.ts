import "server-only"
import { revalidateTag, unstable_cache } from "next/cache"
import { after } from "next/server"
import { DEFAULT_MUSICAL_ID, isKnownMusicalId } from "@/lib/musical-config"
import type { MusicalInfo } from "@/types/musical"
import { getAllMusicals } from "@/data/musicals"
import { createServerClient } from "@/lib/server/supabase-admin"
import { z } from "zod"
import { performanceDetailsSchema } from "@/lib/performance-settings"

const castSchema = z.array(z.object({
  name: z.string().trim().min(1).max(100),
  actor: z.string().trim().min(1).max(100),
  intro: z.string().trim().max(1000).default(""),
  // Local cast photo path (or HTTPS URL). Stored in performance_settings.cast_members.
  image: z.string().trim().max(2000).refine((value) => /^\/(?!\/)/.test(value) || (() => {
    try { return new URL(value).protocol === "https:" } catch { return false }
  })(), "배우 사진은 사이트 내 경로나 HTTPS 주소를 사용해주세요.").optional(),
})).max(100)

function readCast(value: unknown) {
  const parsed = castSchema.safeParse(value)
  return parsed.success ? parsed.data : undefined
}

const settingsTag = "arte-public-performance-settings"

async function readPerformanceSettings(signal?: AbortSignal) {
  // Only public presentation data: never cache accounts, permissions or inventory.
  const query = createServerClient().from("performance_settings").select("musical_id, details, cast_members")
  const { data, error } = await (signal ? query.abortSignal(signal) : query)
  if (error) throw new Error("Performance settings unavailable")
  return data
}

const getCachedPerformanceSettings = unstable_cache(
  () => readPerformanceSettings(AbortSignal.timeout(1500)),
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
  const byId = new Map(data?.map((row) => [row.musical_id, row]))
  const seeded = defaults.map((musical) => {
    const row = byId.get(musical.id)
    const parsed = performanceDetailsSchema.safeParse(row?.details)
    byId.delete(musical.id)
    const cast = readCast(row?.cast_members) ?? musical.cast
    return parsed.success ? { ...musical, ...parsed.data, cast } : { ...musical, cast }
  })
  // A catalog-only performance exists only when its database row exists.
  const sharedGrades = defaults.find(({ id }) => id === DEFAULT_MUSICAL_ID)?.seatGrades ?? []
  const published: MusicalInfo[] = []
  for (const [id, { details, cast_members }] of byId) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) continue
    const parsed = performanceDetailsSchema.safeParse(details)
    if (parsed.success) published.push({ id, ...parsed.data, cast: readCast(cast_members) ?? [], highlights: [], seatGrades: isKnownMusicalId(id) ? sharedGrades : [] })
  }
  return [...published, ...seeded]
}

function refreshPublicCatalog() {
  if (publicRefresh) return publicRefresh
  const generation = publicGeneration
  publicRefresh = Promise.resolve().then(async () => {
    try {
      const data = await getCachedPerformanceSettings()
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

function performanceDateValue(date: string) {
  const match = date.match(/(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일/)
  if (!match) return Number.NEGATIVE_INFINITY
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export async function getLatestPublishedMusical() {
  const musicals = await getPublishedMusicals()
  if (!musicals.length) return null
  return [...musicals]
    .map((musical, index) => ({ musical, index, time: performanceDateValue(musical.date) }))
    .sort((a, b) => (b.time - a.time) || (a.index - b.index))[0].musical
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