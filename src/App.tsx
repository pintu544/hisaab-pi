import { useEffect, useMemo, useState } from 'react'
import demo from '../fixtures/demo.json'
import { netBalances, settlementPlan, splitExpense, udhaarOutstanding, type CreditEntry, type Expense } from './lib/ledger'

type Member = { id: string; name: string }
type Group = { id: string; name: string; members: Member[]; expenses: Expense[] }
type Data = { groups: Group[]; udhaar: CreditEntry[] }
type Tab = 'Groups' | 'Udhaar' | 'Settle' | 'About'
const fresh = (): Data => ({ groups: demo.groups as Group[], udhaar: demo.udhaar as CreditEntry[] })
const uid = () => crypto.randomUUID()
const fmt = (amount: number) => `${amount.toFixed(2)} Pi`
const rupees = (amount: number, rate: number) => `₹${(amount * rate).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`

export default function App() {
  const [data, setData] = useState<Data>(() => {
    try { const stored = localStorage.getItem('hisaab-data-v1'); return stored ? JSON.parse(stored) as Data : fresh() } catch { return fresh() }
  })
  const [tab, setTab] = useState<Tab>('Groups')
  const [groupId, setGroupId] = useState('demo-trip')
  const [rate, setRate] = useState(65)
  const [status, setStatus] = useState('')
  const [account, setAccount] = useState<{ username: string; accessToken: string } | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [splitMode, setSplitMode] = useState<'equal' | 'custom'>('equal')
  const [customShares, setCustomShares] = useState<Record<string, string>>({})
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([])
  const [customerName, setCustomerName] = useState('')

  useEffect(() => { localStorage.setItem('hisaab-data-v1', JSON.stringify(data)) }, [data])
  const piAvailable = Boolean(window.Pi)
  const group = data.groups.find(g => g.id === groupId) ?? data.groups[0]
  const groupBalances = useMemo(() => group ? netBalances(group.members.map(m => m.id), group.expenses) : [], [group])
  const totals = [...new Set(data.udhaar.map(e => e.customer))].reduce((sum, name) => sum + udhaarOutstanding(data.udhaar, name), 0)
  const displayName = (id: string) => group?.members.find(m => m.id === id)?.name ?? 'Unknown member'
  const saveGroup = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const name = String(form.get('name')).trim()
    const names = String(form.get('members')).split(',').map(n => n.trim()).filter(Boolean)
    if (!name || !names.length) { setStatus('Add a group name and at least one member.'); return }
    const created: Group = { id: uid(), name, members: names.map(name => ({ id: uid(), name })), expenses: [] }
    setData(d => ({ ...d, groups: [...d.groups, created] })); setGroupId(created.id); setFormOpen(false); event.currentTarget.reset(); setStatus(`${name} created.`)
  }
  const saveExpense = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!group) return
    const form = new FormData(event.currentTarget), amount = Number(form.get('amount'))
    const payerId = String(form.get('payer')), memberIds = selectedGroupMembers.includes('__none__') ? [] : selectedGroupMembers.length ? selectedGroupMembers : group.members.map(m => m.id)
    try {
      const custom = splitMode === 'custom' ? Object.fromEntries(memberIds.map(id => [id, Math.round(Number(customShares[id] || 0) * 100)])) : undefined
      const expense: Expense = { id: uid(), groupId: group.id, payerId, amount, splits: splitExpense(amount, memberIds, custom), category: String(form.get('category')), note: String(form.get('note')).trim(), createdAt: new Date().toISOString() }
      setData(d => ({ ...d, groups: d.groups.map(g => g.id === group.id ? { ...g, expenses: [...g.expenses, expense] } : g) }))
      setSelectedGroupMembers([]); setCustomShares({}); event.currentTarget.reset(); setStatus('Expense saved to this device.')
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Check the expense details.') }
  }
  const addCreditEntry = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget), name = String(form.get('customer')).trim(), amount = Number(form.get('amount'))
    if (!name || !Number.isFinite(amount) || amount <= 0) { setStatus('Enter a customer and a positive amount.'); return }
    const entry: CreditEntry = { id: uid(), customer: name, kind: String(form.get('kind')) as 'credit' | 'payment', amount, note: String(form.get('note')).trim(), createdAt: new Date().toISOString() }
    setData(d => ({ ...d, udhaar: [...d.udhaar, entry] })); setCustomerName(''); event.currentTarget.reset(); setStatus(`${entry.kind === 'credit' ? 'Credit' : 'Payment'} added for ${name}.`)
  }
  const connect = async () => {
    if (!window.Pi) { setStatus('Pi SDK is unavailable here. Open this app in Pi Browser after registration.'); return }
    setConnecting(true)
    try {
      const auth = await window.Pi.authenticate(['username', 'payments'], payment => { setStatus(`An incomplete payment needs review: ${payment.identifier}`) })
      const response = await fetch('/api/verify', { method: 'POST', headers: { Authorization: `Bearer ${auth.accessToken}` } })
      if (!response.ok) throw new Error(response.status === 501 ? 'Server verification is in demo mode; PI_API_KEY is not configured.' : 'Pi could not verify this account.')
      setAccount({ username: auth.user.username, accessToken: auth.accessToken }); setStatus(`Connected as ${auth.user.username}.`)
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Pi connection failed.') }
    finally { setConnecting(false) }
  }
  const settle = (transfer: { from: string; to: string; amount: number }) => {
    if (!window.Pi || !account) { setStatus('Connect a Pi account in Pi Browser to start a payment.'); return }
    const memo = `Settle ${displayName(transfer.from)} → ${displayName(transfer.to)}`
    const metadata = { groupId: group?.id, from: transfer.from, to: transfer.to }
    window.Pi.createPayment({ amount: transfer.amount, memo, metadata }, {
      onReadyForServerApproval: async paymentId => {
        const response = await fetch('/api/payments/approve', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${account.accessToken}` }, body: JSON.stringify({ paymentId, amount: transfer.amount, memo, metadata }) })
        if (!response.ok) throw new Error('Payment approval failed. Try again after the server is configured.')
      },
      onReadyForServerCompletion: async (paymentId, txid) => {
        const response = await fetch('/api/payments/complete', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${account.accessToken}` }, body: JSON.stringify({ paymentId, txid }) })
        if (!response.ok) throw new Error('Pi did not confirm completion. Check payment status before retrying.')
        setStatus('Pi payment completed and confirmed by the server.')
      },
      onCancel: () => setStatus('Payment cancelled. No ledger entry was changed.'),
      onError: () => setStatus('Pi reported a payment error. No ledger entry was changed.'),
    })
  }
  const exportCsv = () => {
    const rows = [['group','date','category','note','payer','amountPi','shares'], ...data.groups.flatMap(g => g.expenses.map(e => [g.name, e.createdAt, e.category, e.note, g.members.find(m => m.id === e.payerId)?.name ?? '', e.amount, Object.entries(e.splits).map(([id, amount]) => `${g.members.find(m=>m.id===id)?.name ?? id}:${amount}`).join(';')]))]
    const csv = rows.map(row => row.map(cell => `"${String(cell).replaceAll('"','""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), link = document.createElement('a')
    link.href = url; link.download = 'hisaab-expenses.csv'; link.click(); URL.revokeObjectURL(url); setStatus('CSV exported.')
  }
  const reminder = (name: string, amount: number) => `Hi ${name}, your outstanding balance is ${fmt(amount)}. Whenever convenient, please settle it. — Hisaab`
  const groupAction = (action: 'rename'|'delete'|'add-member'|'rename-member'|'remove-member', id?: string) => {
    if (!group) return
    if (action === 'rename') {
      const name = window.prompt('New group name', group.name)?.trim()
      if (name) setData(d => ({ ...d, groups: d.groups.map(g => g.id === group.id ? { ...g, name } : g) }))
    } else if (action === 'delete') {
      if (window.confirm(`Delete “${group.name}” and its local ledger entries?`)) { setData(d => ({ ...d, groups: d.groups.filter(g => g.id !== group.id) })); setGroupId(data.groups.find(g => g.id !== group.id)?.id ?? ''); setStatus('Group deleted from this device.') }
    } else if (action === 'add-member') {
      const name = window.prompt('New member name')?.trim()
      if (name) setData(d => ({ ...d, groups: d.groups.map(g => g.id === group.id ? { ...g, members: [...g.members, { id: uid(), name }] } : g) }))
    } else if (action === 'rename-member' && id) {
      const member = group.members.find(m => m.id === id), name = window.prompt('Member name', member?.name)?.trim()
      if (name) setData(d => ({ ...d, groups: d.groups.map(g => g.id === group.id ? { ...g, members: g.members.map(m => m.id === id ? { ...m, name } : m) } : g) }))
    } else if (action === 'remove-member' && id) {
      const member = group.members.find(m => m.id === id)
      if (member && group.expenses.some(e => e.payerId === id || Object.hasOwn(e.splits, id))) { setStatus(`${member.name} appears in expense history and can’t be removed without changing the ledger.`); return }
      if (member && window.confirm(`Remove ${member.name} from this group?`)) setData(d => ({ ...d, groups: d.groups.map(g => g.id === group.id ? { ...g, members: g.members.filter(m => m.id !== id) } : g) }))
    }
  }
  const transfers = settlementPlan(groupBalances)

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#home" aria-label="Hisaab home"><span className="brand-mark" aria-hidden="true">h</span><span>hisaab</span></a>
      <div className="connection">
        <span className={`connection-dot ${account ? 'is-connected' : ''}`} aria-hidden="true" />
        <span>{account ? account.username : piAvailable ? 'Pi ready' : 'Demo mode'}</span>
        <button className="connect-button" onClick={connect} disabled={connecting || Boolean(account)}>{account ? 'Connected' : connecting ? 'Connecting…' : 'Connect Pi'}</button>
      </div>
    </header>

    <section className="intro" id="home">
      <div className="intro-copy"><p className="date-line">SATURDAY · 19 DECEMBER</p><h1>Money between<br />friends, <em>made clear.</em></h1><p className="intro-text">Share the costs. Settle when it suits you.</p></div>
      <div className="intro-note"><span className="note-mark">✳</span><span><strong>One shared record</strong><small>Saved on this device</small></span></div>
    </section>
    {!piAvailable && <div className="demo-banner"><span className="demo-icon" aria-hidden="true">i</span><p><strong>Demo mode</strong> · Pi SDK isn’t available in this browser. Your ledger works locally; payments need Pi Browser and a registered app.</p></div>}

    <nav className="tabs" aria-label="Main sections">{(['Groups','Udhaar','Settle','About'] as Tab[]).map((item,i)=><button key={item} className={tab===item?'active':''} onClick={()=>setTab(item)} aria-current={tab===item?'page':undefined}><span className="tab-count">0{i+1}</span>{item}</button>)}</nav>
    <div className="workspace">
      {tab==='Groups' && <section className="content-panel"><div className="section-heading"><div><p className="eyebrow">SHARED EXPENSES</p><h2>Your groups</h2></div><button className="outline-button" onClick={()=>setFormOpen(!formOpen)}>{formOpen?'Close':'＋ New group'}</button></div>
        {formOpen && <form className="form-block" onSubmit={saveGroup}><h3>Start a group</h3><div className="field"><label htmlFor="group-name">Group name</label><input id="group-name" name="name" required maxLength={60} placeholder="e.g. Flat 4 groceries" /></div><div className="field"><label htmlFor="group-members">Member names</label><input id="group-members" name="members" required placeholder="Names separated by commas" /><small>Just names; no contact details needed.</small></div><button className="primary-button">Create group</button></form>}
        {group && <><div className="group-switcher">{data.groups.map(g=><button key={g.id} className={group.id===g.id?'selected':''} onClick={()=>{setGroupId(g.id);setSelectedGroupMembers([])}}>{g.name}<span>{g.members.length} people</span></button>)}</div>{group.expenses.some(e=>e.id.startsWith('demo-'))&&<p className="synthetic-label">SYNTHETIC DEMO DATA · FICTIONAL EXAMPLES</p>}<div className="group-summary"><div><span className="summary-label">CURRENT GROUP</span><h3>{group.name}</h3></div><div className="member-stack">{group.members.map((m,i)=><span key={m.id} className={`member-avatar avatar-${i%4}`} title={m.name}>{m.name.slice(0,1).toUpperCase()}</span>)}</div></div>
          <div className="group-actions"><button onClick={()=>groupAction('rename')}>Rename group</button><button onClick={()=>groupAction('add-member')}>＋ Add member</button><button className="danger-action" onClick={()=>groupAction('delete')}>Delete group</button></div>
          <div className="member-balances">{groupBalances.map(b=><div key={b.personId} className="balance-row"><div className={`member-avatar avatar-${group.members.findIndex(m=>m.id===b.personId)%4}`}>{displayName(b.personId).slice(0,1).toUpperCase()}</div><span className="balance-name">{displayName(b.personId)}</span><button className="member-edit" onClick={()=>groupAction('rename-member',b.personId)} aria-label={`Rename ${displayName(b.personId)}`}>Edit</button><button className="member-edit danger-action" onClick={()=>groupAction('remove-member',b.personId)} aria-label={`Remove ${displayName(b.personId)}`}>Remove</button><span className={`balance-value ${b.amount>0.005?'positive':b.amount < -0.005?'negative':''}`}>{Math.abs(b.amount)<0.005?'All square':b.amount>0?`gets ${fmt(b.amount)}`:`owes ${fmt(Math.abs(b.amount))}`}</span></div>)}</div>
          <div className="expense-heading"><h3>Recent expenses</h3><button className="text-button" onClick={exportCsv}>↓ Export CSV</button></div>
          {group.expenses.length===0?<p className="empty-state">No expenses yet. Add the first shared cost below.</p>:<div className="expense-list">{[...group.expenses].reverse().map(e=><article className="expense-row" key={e.id}><span className="category-icon" aria-hidden="true">{e.category==='Food'?'◌':e.category==='Travel'?'↗':'◈'}</span><div className="expense-detail"><strong>{e.note||e.category}</strong><small>{displayName(e.payerId)} paid · {new Date(e.createdAt).toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</small></div><span className="expense-total">{fmt(e.amount)}</span></article>)}</div>}
          <form className="form-block expense-form" onSubmit={saveExpense}><h3>Add an expense</h3><div className="field-grid"><div className="field"><label htmlFor="expense-amount">Amount in Pi</label><input id="expense-amount" name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" required placeholder="0.00" /></div><div className="field"><label htmlFor="expense-payer">Paid by</label><select id="expense-payer" name="payer">{group.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></div></div><div className="field-grid"><div className="field"><label htmlFor="expense-category">Category</label><select id="expense-category" name="category"><option>Food</option><option>Travel</option><option>Home</option><option>Other</option></select></div><div className="field"><label htmlFor="expense-note">Note</label><input id="expense-note" name="note" maxLength={100} placeholder="What was it for?" /></div></div>
          <fieldset className="split-options"><legend>Split between</legend><div className="split-choice"><button type="button" className={splitMode==='equal'?'chosen':''} onClick={()=>setSplitMode('equal')}>Equally</button><button type="button" className={splitMode==='custom'?'chosen':''} onClick={()=>setSplitMode('custom')}>Custom amounts</button></div>{group.members.map(m=><label className="check-row" key={m.id}><span><input type="checkbox" checked={!selectedGroupMembers.includes('__none__')&&(selectedGroupMembers.length===0||selectedGroupMembers.includes(m.id))} onChange={e=>setSelectedGroupMembers(prev=>{const current=prev.includes('__none__')?[]:prev.length?prev:group.members.map(x=>x.id);const next=current.filter(x=>x!==m.id);if(e.target.checked){const selected=[...next,m.id];return selected.length===group.members.length?[]:selected}return next.length?next:['__none__']})}/>{m.name}</span>{splitMode==='custom'&&<span className="custom-amount"><input aria-label={`${m.name} share in Pi`} type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={customShares[m.id]??''} onChange={e=>setCustomShares(s=>({...s,[m.id]:e.target.value}))}/> Pi</span>}</label>)}</fieldset><button className="primary-button">Save expense</button></form>
        </>}</section>}

      {tab==='Udhaar' && <section className="content-panel"><div className="section-heading"><div><p className="eyebrow">SHOP CREDIT</p><h2>Udhaar book</h2></div><span className="ledger-total">{fmt(Math.max(0,totals))}<small>OUTSTANDING</small></span></div><p className="section-lede">Keep a simple record of credit and payments. Entries stay on this device.</p><form className="form-block" onSubmit={addCreditEntry}><h3>Add an entry</h3><div className="field-grid"><div className="field"><label htmlFor="customer-name">Customer</label><input id="customer-name" name="customer" required maxLength={60} value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Customer name" /></div><div className="field"><label htmlFor="entry-kind">Entry type</label><select id="entry-kind" name="kind"><option value="credit">Credit given</option><option value="payment">Payment received</option></select></div></div><div className="field-grid"><div className="field"><label htmlFor="udhaar-amount">Amount in Pi</label><input id="udhaar-amount" name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required placeholder="0.00" /></div><div className="field"><label htmlFor="udhaar-note">Note</label><input id="udhaar-note" name="note" maxLength={100} placeholder="Items or payment detail" /></div></div><button className="primary-button">Save entry</button></form>
        <div className="customer-list"><h3>Customers</h3>{[...new Set(data.udhaar.map(e=>e.customer))].map(name=>{const outstanding=udhaarOutstanding(data.udhaar,name);return <article className="customer-row" key={name}><div className="customer-monogram">{name.slice(0,1).toUpperCase()}</div><div className="customer-detail"><strong>{name}</strong><small>{data.udhaar.filter(e=>e.customer.toLowerCase()===name.toLowerCase()).length} entries</small></div><div className="customer-balance"><strong>{fmt(outstanding)}</strong><small>OUTSTANDING</small></div><button className="icon-action" aria-label={`Copy reminder for ${name}`} onClick={async()=>{try{await navigator.clipboard.writeText(reminder(name,outstanding));setStatus(`Reminder copied for ${name}.`)}catch{setStatus('Clipboard unavailable. Select and copy the reminder text below.')}}}>Copy reminder</button></article>})}</div><div className="reminder-note"><strong>Reminder message</strong><p>{reminder('Ravi',udhaarOutstanding(data.udhaar,'Ravi'))}</p></div>
      </section>}

      {tab==='Settle' && <section className="content-panel"><div className="section-heading"><div><p className="eyebrow">CLOSE THE LOOP</p><h2>Settle up</h2></div><label className="rate-field"><span>₹ per Pi</span><input type="number" min="0" step="0.01" value={rate} onChange={e=>setRate(Number(e.target.value)||0)} aria-label="Rupees per Pi display rate" /></label></div><p className="section-lede">A short payment plan that clears this group’s balances with as few transfers as possible.</p>{data.groups.length>1&&<div className="field"><label htmlFor="settle-group">Group</label><select id="settle-group" value={group?.id??''} onChange={e=>setGroupId(e.target.value)}>{data.groups.map(g=><option value={g.id} key={g.id}>{g.name}</option>)}</select></div>}
        {transfers.length===0?<div className="settled-card"><span className="settled-seal">✓</span><div><h3>Everyone is square</h3><p>New shared expenses will appear here.</p></div></div>:<div className="settlement-list">{transfers.map((t,i)=><article className="settlement-row" key={`${t.from}-${t.to}`}><div className="settlement-index">{String(i+1).padStart(2,'0')}</div><div className="settlement-flow"><div><span className="summary-label">PAYS</span><strong>{displayName(t.from)}</strong></div><span className="flow-arrow" aria-hidden="true">→</span><div><span className="summary-label">TO</span><strong>{displayName(t.to)}</strong></div></div><div className="settlement-amount"><strong>{fmt(t.amount)}</strong><small>{rupees(t.amount,rate)}</small></div><button className="primary-button pay-button" onClick={()=>settle(t)}>Pay in Pi</button></article>)}</div>}
        <div className="settle-footnote"><span>i</span><p>₹ is a display estimate only. Payments use Pi and are verified by Pi’s server.</p></div></section>}

      {tab==='About' && <section className="content-panel about-panel"><p className="eyebrow">ABOUT THIS LEDGER</p><h2>Clear accounts,<br />calmer conversations.</h2><p>Hisaab helps a group share expenses and gives a small shop a simple udhaar book. It records what you enter and suggests who can settle with whom.</p><div className="about-rule"/><h3>Privacy, in plain words</h3><ul><li>Groups, expenses, and udhaar entries are saved in this browser’s local storage.</li><li>There is no account system, cloud database, or analytics in this demo.</li><li>Pi sign-in sends your access token to this app’s server so it can verify your Pi account.</li><li>Only a Pi payment you approve is sent to Pi. Do not enter sensitive personal details.</li><li>Clear this browser’s site data to remove the local ledger.</li></ul><div className="demo-disclosure"><span className="demo-icon">i</span><p><strong>Synthetic demo data</strong><br />The first visit starts with fictional example entries. They are clearly marked and saved locally. New entries stay on your device and aren’t sent to a Hisaab database.</p></div><h3>Pi integration status</h3><p className="integration-copy">{piAvailable?'The Pi SDK is available in this browser. Account verification and payment settlement also require configured server endpoints.':'Pi SDK is unavailable in this browser. Open in Pi Browser after app registration to enable sign-in and payments.'} The server needs a private <code>PI_API_KEY</code>; this app never puts it in browser code.</p></section>}
    </div>
    <footer className="page-footer"><span>HISAAB · A SMALL LEDGER FOR SHARED THINGS</span><span>Local first. Clear always.</span></footer>
    <div className="live-status" role="status" aria-live="polite">{status}</div>
    <div className="rate-display" aria-live="polite">Display estimate: ₹{rate} per Pi</div>
  </main>
}
