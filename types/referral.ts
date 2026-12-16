export type ReferralLinkKind = "presale" | "member"

export type ReferralLink = {
  id: string
  token: string
  label: string
  kind: ReferralLinkKind
  maxUses: number | null
  usedCount: number
  isActive: boolean
  createdAt: string
}

export type ReferralLinkInfo = {
  valid: boolean
  code?: string
  label?: string
  kind?: ReferralLinkKind
}

export type ReferralSignupFinalizeResult = {
  success: boolean
  applicable?: boolean
  code?: string
  status?: string
  alreadyApproved?: boolean
}
