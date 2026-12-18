"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/components/auth/auth-provider"

export default function LogoutButton() {
  const router = useRouter()
  const { signOut } = useAuth()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)

  const handleSignOut = async () => {
    setPending(true)
    setFailed(false)
    try {
      await signOut()
      router.replace("/")
      router.refresh()
    } catch {
      setFailed(true)
      setPending(false)
    }
  }

  return (
    <>
      <Button type="button" variant="outline" onClick={handleSignOut} disabled={pending} className="h-11 w-full rounded-lg border-gray-300 bg-white text-gray-700 hover:bg-gray-100">
        <LogOut className="mr-2 h-4 w-4" />
        {pending ? "로그아웃 중..." : "로그아웃"}
      </Button>
      {failed && <p role="alert" className="arte-error-shake text-sm text-red-600">로그아웃하지 못했습니다. 다시 시도해주세요.</p>}
    </>
  )
}
