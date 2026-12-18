import HomeScreen from "@/components/home-screen"
import { getPublishedMusicals } from "@/lib/server/performances"
// Cached public page: admins invalidate it after saving performances.
export const revalidate = 60

export default async function HomePage() {
  return <HomeScreen musicals={await getPublishedMusicals()} />
}