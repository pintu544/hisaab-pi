# DESIGN
Stack: Vite + React + TypeScript + Tailwind? Keep zero-heavy: Vite React TS, plain CSS (fast, small bundle for Pi Browser/low-end). No backend DB; localStorage persistence; Vercel serverless for Pi Platform API.
Audience research: Pi Browser users, mobile-first, emerging markets — big tap targets, high contrast, works offline-ish, minimal assets, English simple copy, Pi purple/gold accent but original branding (no Pi logo misuse).
Layout: header (app, Pi connect status), tabs: Groups | Udhaar | Settle | About/Privacy. Cards, balance chips (green owed to you / red you owe), settlement plan list with Pay in Pi buttons.
Core logic in src/lib/ledger.ts pure functions + tests.
