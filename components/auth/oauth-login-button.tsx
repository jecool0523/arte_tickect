"use client"

import { useState } from "react"
import { LogIn, MessageCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getSupabaseBrowserClient } from "@/lib/supabase"

type Provider = "google" | "kakao"

const providers: Record<Provider, { label: string; pending: string; className: string; Icon: typeof LogIn }> = {
  google: {
    label: "Google로 계속하기",
    pending: "Google로 이동 중...",
    className: "bg-purple-600 text-white hover:bg-purple-700",
    Icon: LogIn,
  },
  kakao: {
    label: "카카오로 계속하기",
    pending: "카카오로 이동 중...",
    // Kakao brand guideline: #FEE500 background with black (85%) label.
    className: "bg-[#FEE500] text-black/85 hover:bg-[#FADA0A]",
    Icon: MessageCircle,
  },
}

function safeNextPath(path: string) {
  return path.startsWith("/") && !path.startsWith("//") ? path : "/profile"
}

export default function OAuthLoginButton({ next = "/profile" }: { next?: string }) {
  const [pending, setPending] = useState<Provider | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const signIn = async (provider: Provider) => {
    setPending(provider)
    setErrorMessage(null)

    const callbackUrl = new URL("/auth/callback", window.location.origin)
    callbackUrl.searchParams.set("next", safeNextPath(next))

    const { error } = await getSupabaseBrowserClient().auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl.toString() },
    })

    if (error) {
      setErrorMessage(`${provider === "kakao" ? "카카오" : "Google"} 로그인을 시작하지 못했습니다. 잠시 후 다시 시도해주세요.`)
      setPending(null)
    }
  }

  return (
    <div className="space-y-3">
      {(Object.keys(providers) as Provider[]).map((provider) => {
        const { label, pending: pendingLabel, className, Icon } = providers[provider]
        return (
          <Button
            key={provider}
            type="button"
            onClick={() => signIn(provider)}
            disabled={pending !== null}
            className={`h-11 w-full rounded-lg font-semibold shadow-sm ${className}`}
          >
            <Icon className="mr-2 h-5 w-5" />
            {pending === provider ? pendingLabel : label}
          </Button>
        )
      })}
      {errorMessage && <p role="alert" className="text-sm text-red-600">{errorMessage}</p>}
    </div>
  )
}
