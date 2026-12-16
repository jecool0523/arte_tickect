export const SPONSOR_TRANSFER = {
  bank: "카카오뱅크",
  accountNumber: "3333383376277",
  holder: "제시원",
} as const

export function sponsorTossTransferLink(amount: number) {
  const params = new URLSearchParams({
    bank: SPONSOR_TRANSFER.bank,
    accountNo: SPONSOR_TRANSFER.accountNumber,
    amount: String(amount),
  })
  return `supertoss://send?${params.toString()}`
}
