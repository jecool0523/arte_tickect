import { NextResponse } from "next/server"
import { createServerClient } from "@/lib/server/supabase-admin"
import {
  buildUnavailableSeats,
  getBookingTableName,
  summarizeBookings,
} from "@/lib/musical-config"

export const dynamic = "force-dynamic"
export const revalidate = 0

const headers = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
}

function inventoryUnavailable() {
  return NextResponse.json({ success: false, error: "좌석 현황을 확인하지 못했습니다. 잠시 후 다시 시도해주세요." }, { status: 503, headers })
}

export async function GET(_request: Request, { params }: { params: Promise<{ musicalId: string }> }) {
  const { musicalId } = await params
  const tableName = getBookingTableName(musicalId)

  if (!tableName) {
    return NextResponse.json({ error: "존재하지 않는 공연 ID입니다." }, { status: 404, headers })
  }

  try {
    // One round trip: the same confirmed rows feed both the seat map and the statistics.
    const { data: bookings, error } = await createServerClient()
      .from(tableName)
      .select("selected_seats, seat_grade, student_id")
      .eq("status", "confirmed")

    if (error) {
      console.error("Seat status query failed", { code: error.code })
      return inventoryUnavailable()
    }

    return NextResponse.json(
      {
        success: true,
        unavailableSeats: buildUnavailableSeats(bookings),
        statistics: summarizeBookings(bookings),
        message: bookings?.length ? `${bookings.length} bookings loaded.` : "No bookings yet. All seats are selectable.",
        timestamp: new Date().toISOString(),
      },
      { headers },
    )
  } catch {
    console.error("Seat status load failed")
    return inventoryUnavailable()
  }
}
