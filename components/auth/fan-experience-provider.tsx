"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import FanLevelUpCelebration from "@/components/auth/fan-level-up-celebration"
import { detectFanLevelUp, koreaVisitDate, type FanExperience, type FanLevelUpEvent } from "@/lib/fan-experience"

type FanState = { userId: string; experience: FanExperience | null; unavailable: boolean }
const FanContext = createContext<{ experience: FanExperience | null; unavailable: boolean }>({ experience: null, unavailable: false })

export function FanExperienceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const userId = user?.id
  const [state, setState] = useState<FanState | null>(null)
  const [levelUp, setLevelUp] = useState<FanLevelUpEvent | null>(null)

  useEffect(() => {
    if (!userId) { setState(null); setLevelUp(null); return }
    const controller = new AbortController()
    let busy = false
    let refreshQueued = false
    let recordedDay = ""
    let retryNeeded = false
    let knownLevel: string | null = null
    let loadedKnownLevel = false
    const levelStorageKey = `arte-fan-level:${userId}`
    const visitStorageKey = `arte-fan-visit:${userId}`
    const experienceStorageKey = `arte-fan-cache:${userId}`
    const readKnownLevel = () => {
      try { return window.localStorage.getItem(levelStorageKey) } catch { return null }
    }
    const rememberLevel = (level: string) => {
      try { window.localStorage.setItem(levelStorageKey, level) } catch { /* storage unavailable */ }
    }
    const readStorage = (key: string) => {
      try { return window.localStorage.getItem(key) } catch { return null }
    }
    const writeStorage = (key: string, value: string) => {
      try { window.localStorage.setItem(key, value) } catch { /* storage unavailable */ }
    }
    setLevelUp(null)
    // A same-day reload already recorded today's visit; reuse the cached snapshot
    // instead of sending another fan-visit request on every page load.
    let seededFromCache = false
    const mountDay = koreaVisitDate()
    if (readStorage(visitStorageKey) === mountDay) {
      try {
        const cached = JSON.parse(readStorage(experienceStorageKey) ?? "null") as FanExperience | null
        if (cached && cached.visitedToday && cached.visitDate === mountDay && typeof cached.level === "string" && typeof cached.totalXp === "number") {
          recordedDay = mountDay
          seededFromCache = true
          setState({ userId, experience: cached, unavailable: false })
        }
      } catch { /* ignore corrupt cache */ }
    }
    const refresh = async (force = false) => {
      const today = koreaVisitDate()
      const shouldRecordVisit = recordedDay !== today
      if (controller.signal.aborted || document.visibilityState !== "visible") return
      if (busy) {
        refreshQueued ||= force
        return
      }
      if (!force && !shouldRecordVisit && !retryNeeded) return
      busy = true
      try {
        const response = await fetch("/api/profile/fan-experience", {
          method: shouldRecordVisit ? "POST" : "GET",
          ...(shouldRecordVisit ? { headers: { "Content-Type": "application/json" }, body: "{}" } : {}),
          cache: "no-store",
          signal: controller.signal,
        })
        if (!response.ok) throw new Error("Fan activity unavailable")
        const { experience } = await response.json() as { experience: FanExperience }
        if (!controller.signal.aborted) {
          if (!loadedKnownLevel) { knownLevel = readKnownLevel(); loadedKnownLevel = true }
          const levelUpEvent = detectFanLevelUp(knownLevel, experience)
          if (levelUpEvent) setLevelUp(levelUpEvent)
          if (typeof experience.level === "string" && experience.level && experience.level !== knownLevel) {
            knownLevel = experience.level
            rememberLevel(experience.level)
          }
          recordedDay = experience.visitedToday ? experience.visitDate : ""
          if (recordedDay) {
            writeStorage(visitStorageKey, recordedDay)
            writeStorage(experienceStorageKey, JSON.stringify(experience))
          }
          retryNeeded = false
          setState({ userId, experience, unavailable: false })
        }
      } catch {
        if (!controller.signal.aborted) {
          retryNeeded = true
          setState({ userId, experience: null, unavailable: true })
        }
      } finally {
        busy = false
        if (refreshQueued) {
          refreshQueued = false
          void refresh(true)
        }
      }
    }
    const refreshVisibleActivity = () => { void refresh(true) }
    const restorePage = (event: PageTransitionEvent) => { if (event.persisted) void refresh(true) }
    if (!seededFromCache) void refresh(true)
    document.addEventListener("visibilitychange", refreshVisibleActivity)
    window.addEventListener("arte-fan-activity-changed", refreshVisibleActivity)
    window.addEventListener("online", refreshVisibleActivity)
    window.addEventListener("pageshow", restorePage)
    const timer = window.setInterval(() => { void refresh() }, 60_000)
    return () => {
      controller.abort()
      document.removeEventListener("visibilitychange", refreshVisibleActivity)
      window.removeEventListener("arte-fan-activity-changed", refreshVisibleActivity)
      window.removeEventListener("online", refreshVisibleActivity)
      window.removeEventListener("pageshow", restorePage)
      window.clearInterval(timer)
    }
  }, [userId])

  const current = state?.userId === userId ? state : null
  return <FanContext.Provider value={{ experience: current?.experience ?? null, unavailable: current?.unavailable ?? false }}>
    {children}
    <FanLevelUpCelebration event={levelUp} onClose={() => setLevelUp(null)} />
  </FanContext.Provider>
}
export function useFanExperience() { return useContext(FanContext) }
