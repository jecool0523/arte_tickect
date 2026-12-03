import { NextResponse } from "next/server"
import { createServerClient } from "@/lib/server/supabase-admin"
import {
  EMPTY_SEAT_STATISTICS,
  buildUnavailableSeats,
  createEmptyUnavailableSeats,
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
      return NextResponse.json(
        {
          success: true,
          unavailableSeats: createEmptyUnavailableSeats(),
          statistics: EMPTY_SEAT_STATISTICS,
          message: "Could not load reserved seats. All seats are shown as selectable.",
        },
        { headers },
      )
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
    return NextResponse.json(
      {
        success: true,
        unavailableSeats: createEmptyUnavailableSeats(),
        statistics: EMPTY_SEAT_STATISTICS,
        message: "Server error while loading seat status. All seats are shown as selectable.",
      },
      { headers },
    )
  }
}
