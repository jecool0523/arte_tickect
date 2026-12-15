import { NextResponse } from "next/server"
import { arteIntroUrl } from "@/lib/arte-intro"

export function GET() {
  return NextResponse.redirect(arteIntroUrl)
}
