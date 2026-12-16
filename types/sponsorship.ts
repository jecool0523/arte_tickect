export type SponsorshipState = {
  sponsor: boolean
  totalCredit: number
  approvedCount: number
  pendingCount: number
}

export type AdminSponsorshipRequest = {
  id: string
  email: string
  displayName: string | null
  studentId: string | null
  amount: number
  message: string | null
  requestedAt: string
  alreadyPresale: boolean
}

export type SponsorshipSubmission = {
  id: string
  amount: number
  message: string | null
  status: "pending"
}
