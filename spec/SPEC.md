# SPEC — Hisaab (Pi Next Hackathon 2026)
Official: https://developers.minepi.com/hackathon — 200,000 USDT pool; Judges' Pick 25k/15k/10k; Community up to 2 teams share 150k; deadline Jan 5 2027 23:59 PST (Jan 6 07:59 UTC / 13:29 IST); developers/teams/startups worldwide; up to 3 apps; Mainnet Pi apps; must follow Mainnet Listing Requirements, integrate Pi auth + payments; demo video <3 min.
Product: Hisaab — group expense splitting + shop udhaar ledger, settle balances in Pi.
Users: roommates, travel groups, small shops/customers in Pi ecosystem (mobile-first, low-end Android).
Features (must): groups CRUD (localStorage), members, expenses (payer, amount Pi + optional ₹ display rate input, equal/custom split, category, note), net balances, minimum-transaction settlement plan (greedy netting, tested), udhaar ledger (customer, credit/payment entries, outstanding, reminder text copy), settle-in-Pi via Pi.createPayment when in Pi Browser (demo mode labelled otherwise), Pi.authenticate (username+payments scopes, onIncompletePayment), CSV export, seed demo data labelled synthetic, privacy page section, English UI.
Backend (Vercel functions): POST /api/verify (Bearer token -> https://api.minepi.com/v2/me), POST /api/payments/approve, /api/payments/complete using PI_API_KEY env server-side only; 501 {demo:true} when key absent. Never expose key client-side.
Non-goals: escrow claims, real-money custody, scraping, fake users/metrics.
Acceptance: node:test suite for netting/split/ledger; build passes; live URL loads; demo mode honest.
