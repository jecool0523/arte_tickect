"use client"

import { useEffect, useState } from "react"
import HomeSplash from "@/components/home-splash"
import HomeVisitorNotice from "@/components/home-visitor-notice"
import { claimHomeSplash } from "@/lib/home-splash"

function browserSessionStorage() {
  try { return window.sessionStorage } catch { return null }
}

export default function HomeIntro() {
  const [intro, setIntro] = useState<"pending" | "show" | "skip">("pending")

  useEffect(() => {
    setIntro(claimHomeSplash(browserSessionStorage()) ? "show" : "skip")
  }, [])

  return (
    <>
      {intro === "show" && <HomeSplash />}
      <HomeVisitorNotice introReady={intro !== "pending"} splashActive={intro === "show"} />
    </>
  )
}
