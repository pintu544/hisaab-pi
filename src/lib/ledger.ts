export type Expense = { id: string; groupId: string; payerId: string; amount: number; splits: Record<string, number>; category: string; note: string; createdAt: string }
export type Balance = { personId: string; amount: number }
export type Transfer = { from: string; to: string; amount: number }
export type CreditEntry = { id: string; customer: string; kind: 'credit' | 'payment'; amount: number; note: string; createdAt: string }

export function splitExpense(amount: number, memberIds: string[], custom?: Record<string, number>): Record<string, number> {
  if (!Number.isFinite(amount) || amount <= 0 || !memberIds.length || new Set(memberIds).size !== memberIds.length) throw new Error('Enter a positive amount and at least one unique member.')
  const cents = Math.round(amount * 100)
  if (custom) {
    const values = memberIds.map(id => custom[id])
    if (values.some(v => !Number.isFinite(v) || v < 0) || Math.abs(values.reduce((a, b) => a + b, 0) - cents) > 1) throw new Error('Custom shares must add up to the expense total.')
    const result: Record<string, number> = {}
    memberIds.forEach((id, i) => { result[id] = Math.round(values[i]) / 100 })
    const delta = Math.round((cents - Object.values(result).reduce((a, b) => a + b * 100, 0)))
    if (delta) result[memberIds[0]] += delta / 100
    return result
  }
  const base = Math.floor(cents / memberIds.length), remainder = cents - base * memberIds.length
  return Object.fromEntries(memberIds.map((id, i) => [id, (base + (i < remainder ? 1 : 0)) / 100]))
}

export function netBalances(memberIds: string[], expenses: Expense[]): Balance[] {
  const net = new Map(memberIds.map(id => [id, 0]))
  for (const e of expenses) {
    if (!Number.isFinite(e.amount) || e.amount < 0 || !net.has(e.payerId)) continue
    net.set(e.payerId, (net.get(e.payerId) ?? 0) + e.amount)
    for (const [id, share] of Object.entries(e.splits)) if (net.has(id) && Number.isFinite(share)) net.set(id, (net.get(id) ?? 0) - share)
  }
  return memberIds.map(personId => ({ personId, amount: Math.round((net.get(personId) ?? 0) * 100) / 100 }))
}

export function settlementPlan(balances: Balance[]): Transfer[] {
  const debtors = balances.filter(b => b.amount < -0.005).map(b => ({ id: b.personId, cents: Math.round(-b.amount * 100) })).sort((a, b) => b.cents - a.cents)
  const creditors = balances.filter(b => b.amount > 0.005).map(b => ({ id: b.personId, cents: Math.round(b.amount * 100) })).sort((a, b) => b.cents - a.cents)
  const transfers: Transfer[] = []; let d = 0, c = 0
  while (d < debtors.length && c < creditors.length) {
    const cents = Math.min(debtors[d].cents, creditors[c].cents)
    if (cents) transfers.push({ from: debtors[d].id, to: creditors[c].id, amount: cents / 100 })
    debtors[d].cents -= cents; creditors[c].cents -= cents
    if (!debtors[d].cents) d++; if (!creditors[c].cents) c++
  }
  return transfers
}

export function udhaarOutstanding(entries: CreditEntry[], customer: string): number {
  const cents = entries.filter(e => e.customer.toLocaleLowerCase() === customer.toLocaleLowerCase()).reduce((sum, e) => sum + (e.kind === 'credit' ? 1 : -1) * Math.round(e.amount * 100), 0)
  return Math.max(0, Math.round(cents) / 100)
}
