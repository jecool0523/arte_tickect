import "server-only"
import { publicReviewSelect } from "@/lib/reviews"
import { createServerClient } from "@/lib/server/supabase-admin"
import type { PublicReviewRow } from "@/types/supabase"

// Public review list; detail pages cache this with their ISR render.
export async function getPublicReviews(musicalId: string): Promise<PublicReviewRow[]> {
  const { data, error } = await createServerClient().from("reviews")
    .select(publicReviewSelect)
    .eq("musical_id", musicalId)
    .order("created_at", { ascending: false })
  if (error) throw new Error("Reviews unavailable")
  return data ?? []
}
