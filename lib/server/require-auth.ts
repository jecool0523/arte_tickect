import "server-only"

import { redirect } from "next/navigation"
import { createAuthServerClient } from "@/lib/server/supabase-auth"
import { isProfileComplete } from "@/lib/profile"

const profileColumns = "username, display_name, student_id, contact_number, profile_completed_at, is_presale_user"

function safeRelativePath(path: string) {
  return path.startsWith("/") && !path.startsWith("//") ? path : "/"
}

async function requireSession(nextPath: string) {
  const supabase = await createAuthServerClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    redirect(`/login?next=${encodeURIComponent(safeRelativePath(nextPath))}`)
  }

  return { supabase, user }
}

export async function requireAuthUser(nextPath: string, allowIncomplete = false) {
  const { supabase, user } = await requireSession(nextPath)

  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select(profileColumns).eq("id", user.id).maybeSingle()
  if (profileError) throw new Error("Profile is temporarily unavailable")
  if (!allowIncomplete && !isProfileComplete(profile)) redirect(`/profile/setup?next=${encodeURIComponent(safeRelativePath(nextPath))}`)

  return { supabase, user, profile }
}

export async function requireAdminUser(nextPath: string) {
  // Admins do not need their profile row here; only the role check runs.
  const { supabase, user } = await requireSession(nextPath)

  const { data: isAdmin, error } = await supabase.rpc("is_current_user_admin")

  if (error || !isAdmin) {
    redirect(`/profile?error=admin_required`)
  }

  return { supabase, user }
}
