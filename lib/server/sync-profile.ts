import "server-only"

import type { User } from "@supabase/supabase-js"
import { createServerClient } from "@/lib/server/supabase-admin"
import { createAuthServerClient } from "@/lib/server/supabase-auth"

// Google uses avatar_url/picture; Kakao (via Supabase) uses avatar_url/picture or profile_image.
function avatarFromMetadata(meta: Record<string, unknown>) {
  const value = meta.avatar_url ?? meta.picture ?? meta.profile_image
  return typeof value === "string" && /^https:\/\//.test(value) ? value : null
}

/** Pass `verifiedUser` only when it came from a server-side exchange/getUser() in this request. */
export async function syncProfileFromAuth(userId: string, verifiedUser?: User) {
  let user = verifiedUser
  if (!user) {
    const authClient = await createAuthServerClient()
    const { data, error } = await authClient.auth.getUser()
    if (error || !data.user) return { success: false, error: "User not found" }
    user = data.user
  }
  if (user.id !== userId) return { success: false, error: "User not found" }

  const avatarUrl = avatarFromMetadata(user.user_metadata || {})
  if (!avatarUrl) {
    return { success: true, synced: false, message: "No metadata to sync" }
  }

  const { error: updateError } = await createServerClient()
    .from("profiles")
    .update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() })
    .eq("id", userId)

  if (updateError) {
    console.error("Profile sync failed", { code: updateError.code })
    return { success: false, error: "Profile sync failed" }
  }

  return { success: true, synced: true, avatarUrl }
}
