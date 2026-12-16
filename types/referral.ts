export type ReferralLink = {
  id: string
  token: string
  label: string
  maxUses: number | null
  usedCount: number
  isActive: boolean
  createdAt: string
}

export type ReferralLinkInfo = {
  valid: boolean
  code?: string
  label?: string
}
