import "server-only"
import { createServerClient } from "@/lib/server/supabase-admin"
import {
  buildUnavailableSeats,
  getBookingTableName,
  summarizeBookings,
  type SeatStatistics,
  type UnavailableSeats,
} from "@/lib/musical-config"

export type SeatInventory = {
  unavailableSeats: UnavailableSeats
  statistics: SeatStatistics
}

// One round trip: the same confirmed rows feed both the seat map and the statistics.
export async function getSeatInventory(musicalId: string): Promise<SeatInventory> {
  const tableName = getBookingTableName(musicalId)
  if (!tableName) throw new Error("Unknown musical")

  const { data: bookings, error } = await createServerClient()
    .from(tableName)
    .select("selected_seats, seat_grade, student_id")
    .eq("status", "confirmed")
  if (error) throw new Error("Seat status query failed")

  return {
    unavailableSeats: buildUnavailableSeats(bookings),
    statistics: summarizeBookings(bookings),
  }
}
