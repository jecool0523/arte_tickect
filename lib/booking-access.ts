// Shared preflight shape between the booking access reader and client pages.
// Display/preflight only: book_musical_seats rechecks time and permission atomically.
export type BookingAccess = {
  success: true
  isOpen: boolean
  isBeforeStart: boolean
  isAfterEnd: boolean
  presale: boolean
  authenticated: boolean
  startTime: string
  endTime: string
  code: string
  message: string
  presaleLimit: number | null
  presaleRemaining: number | null
}
