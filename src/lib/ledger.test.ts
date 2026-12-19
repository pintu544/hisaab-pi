import test from 'node:test'
import assert from 'node:assert/strict'
import { netBalances, settlementPlan, splitExpense, udhaarOutstanding, type Expense } from './ledger.ts'

test('equal split accounts for every cent', () => assert.deepEqual(splitExpense(10, ['a','b','c']), { a: 3.34, b: 3.33, c: 3.33 }))
test('custom split validates and allocates cents', () => {
  assert.deepEqual(splitExpense(9, ['a','b'], { a: 250, b: 650 }), { a: 2.5, b: 6.5 })
  assert.throws(() => splitExpense(9, ['a','b'], { a: 100, b: 100 }))
})
test('balances net payer and shares, then greedily settle with minimum transfers', () => {
  const expenses: Expense[] = [
    { id:'1', groupId:'g', payerId:'a', amount:90, splits:{a:30,b:30,c:30}, category:'Food', note:'', createdAt:'' },
    { id:'2', groupId:'g', payerId:'b', amount:30, splits:{a:10,b:10,c:10}, category:'Food', note:'', createdAt:'' },
  ]
  const balances = netBalances(['a','b','c'], expenses)
  assert.deepEqual(balances.map(b=>b.amount), [50,-10,-40])
  assert.deepEqual(settlementPlan(balances), [{from:'c',to:'a',amount:40},{from:'b',to:'a',amount:10}])
  assert.equal(settlementPlan([{personId:'a',amount:-5},{personId:'b',amount:-5},{personId:'c',amount:10}]).length, 2)
})
test('udhaar totals are case insensitive, ignore overpayment beyond zero', () => {
  const entries = [
    {id:'1',customer:'Ravi',kind:'credit' as const,amount:20,note:'',createdAt:''},
    {id:'2',customer:'ravi',kind:'payment' as const,amount:5,note:'',createdAt:''},
  ]
  assert.equal(udhaarOutstanding(entries,'RAVI'), 15)
  assert.equal(udhaarOutstanding([{...entries[1],amount:30}], 'Ravi'), 0)
})
