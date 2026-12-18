"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import type { Session, User } from "@supabase/supabase-js"

type AuthContextValue = {
  user: User | null
  session: Session | null
  loading: boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

// The Supabase browser SDK is ~50 KB; load it after hydration instead of
// shipping it in the first-paint bundle of every public page.
let supabaseModule: Promise<typeof import("@/lib/supabase")> | null = null
function loadSupabase() {
  supabaseModule ??= import("@/lib/supabase")
  return supabaseModule
}

type IdleScheduler = {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number
  cancelIdleCallback?: (handle: number) => void
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    const { getSupabaseBrowserClient } = await loadSupabase()
    const { data: { session } } = await getSupabaseBrowserClient().auth.getSession()
    setSession(session)
  }

  const signOut = async () => {
    const { getSupabaseBrowserClient } = await loadSupabase()
    const { error } = await getSupabaseBrowserClient().auth.signOut()
    if (error) throw error
    setSession(null)
  }

  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined

    const start = async () => {
      try {
        const { getSupabaseBrowserClient } = await loadSupabase()
        if (!active) return
        const supabase = getSupabaseBrowserClient()

        // Supabase emits INITIAL_SESSION after restoring the persisted browser session.
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: Session | null) => {
          setSession(session)
          setLoading(false)
        })
        unsubscribe = () => subscription.unsubscribe()
      } catch {
        if (active) setLoading(false)
      }
    }

    const idleWindow = window as unknown as IdleScheduler
    const handle = idleWindow.requestIdleCallback
      ? idleWindow.requestIdleCallback(() => { void start() }, { timeout: 1200 })
      : window.setTimeout(() => { void start() }, 1)

    return () => {
      active = false
      if (idleWindow.requestIdleCallback) idleWindow.cancelIdleCallback?.(handle)
      else window.clearTimeout(handle)
      unsubscribe?.()
    }
  }, [])

  return (
    <AuthContext.Provider value={{ user: session?.user ?? null, session, loading, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error("useAuth must be used inside AuthProvider")
  return context
}
