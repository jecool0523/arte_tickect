import type React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"
import { Toaster } from "@/components/ui/toaster"
import { BookingDraftProvider } from "@/components/booking-draft-provider"
import { AuthProvider } from "@/components/auth/auth-provider"
import { FanExperienceProvider } from "@/components/auth/fan-experience-provider"
import NavigationFeedback from "@/components/navigation-feedback"
import { getLatestPublishedMusical } from "@/lib/server/performances"

const inter = Inter({ subsets: ["latin"] })

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://arte-tickecting.vercel.app"

export async function generateMetadata(): Promise<Metadata> {
  let shareImage = "/toc-toc/poster.jpg"
  try {
    const latest = await getLatestPublishedMusical()
    if (latest?.posterImage) shareImage = latest.posterImage
  } catch {
    // Keep the checked-in fallback if public performance data is unavailable.
  }

  return {
    metadataBase: new URL(siteUrl),
    title: {
      template: "%s | DIMI-ARTE",
      default: "디미고 아르떼",
    },
    description: "한국 디지털 미디어 고등학교(DIMIGO)의 연극/뮤지컬 동아리 아르떼(ARTE) 티켓팅 사이트입니다.",
    keywords: [
      "뮤지컬",
      "예매",
      "티켓",
      "tickecting",
      "ARTE",
      "아르떼",
      "arte",
      "DIMI",
      "dimigo",
      "한국디지털미디어고등학교",
      "디미고",
    ],
    authors: [{ name: "Jesiwon in Team ARTE" }],
    creator: "ARTE",
    openGraph: {
      title: "DIMI-ARTE",
      description: "디미고 연극/뮤지컬 동아리 ARTE의 공식 사이트",
      url: siteUrl,
      siteName: "DIMI-ARTE",
      images: [
        {
          url: shareImage,
        },
      ],
      locale: "ko_KR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "DIMI-ARTE",
      description: "디미고 연극/뮤지컬 동아리 ARTE의 공식 사이트",
      images: [shareImage],
    },
    icons: {
      icon: { url: "/arte_logo.ico", type: "image/x-icon" },
    },
    verification: {
      google: "8dWSZu37D_Ii3mHGfkZ3bBoyxWazDyLAroX2qVjJsuA",
      other: {
        "naver-site-verification": "da49b920f4d652fbcd0b3023cf55b32790e2f792", // 네이버 서치어드바이저용
      },
    },
    generator: "v0.app",
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko">
      <body className={inter.className}>
        <AuthProvider>
          <FanExperienceProvider><BookingDraftProvider>{children}</BookingDraftProvider></FanExperienceProvider>
          <NavigationFeedback />
          <Toaster />
          <Analytics />
        </AuthProvider>
      </body>
    </html>
  )
}
