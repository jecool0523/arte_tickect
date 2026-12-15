import type { MetadataRoute } from "next"
import { getPublishedMusicals } from "@/lib/server/performances"

export const dynamic = "force-dynamic"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://arte-tickecting.vercel.app"
  const lastModified = new Date()

  return [
    {
      url: baseUrl,
      lastModified,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/performances`,
      lastModified,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...(await getPublishedMusicals()).map((musical) => ({
      url: `${baseUrl}/performances/${musical.id}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ]
}