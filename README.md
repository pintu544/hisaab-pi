# Hisaab

**Live demo:** https://hisaab-pi-five.vercel.app

A mobile-first shared expense and shop credit ledger, built as a Pi Browser ready demo. Groups, expenses, settlement suggestions, and udhaar entries are stored in this browser only. The included example records are fictional and labelled **Synthetic demo data** in the app.

## Local development

Requirements: Node.js 22 or newer (the test command uses Node's built-in TypeScript stripping).

```sh
npm install
npm run dev
npm test
npm run build
```

Without `window.Pi`, the app clearly reports demo mode. For Pi integration, register the app in the Pi Developer Portal, configure its server API key as `PI_API_KEY`, and load it in Pi Browser. Optional `.env` setting: `VITE_PI_SANDBOX=true` for Pi SDK sandbox mode. Never set the server API key as a `VITE_` variable.

## Vercel API functions

- `POST /api/verify` accepts the Pi access token in `Authorization: Bearer …` and checks it with Pi `/v2/me`.
- `POST /api/payments/approve` accepts `{ "paymentId": "…" }`.
- `POST /api/payments/complete` accepts `{ "paymentId": "…", "txid": "…" }`.

The payment functions call Pi Platform API using `Authorization: Key …`. If `PI_API_KEY` is missing, all endpoints return `501 { "demo": true, "error": "PI_API_KEY not configured" }`. No API key is sent to the browser. Payment completion remains subject to Pi’s server verification.

## Data and privacy

There is no database or analytics. Hisaab stores groups and ledger entries in local storage on the device. Clearing the browser's site data removes them. Pi sign-in sends its access token to `/api/verify` for server-side verification. Avoid entering sensitive personal information. CSV export is generated on-device.

`fixtures/demo.json` is a fixed, versioned sample with stable IDs and a documented reference date. It initializes a fresh browser once; existing records are never overwritten or reseeded.

## Current limits

No app registration, Mainnet listing, configured Pi API key, deployed URL, or real user activity is claimed here. The ₹/Pi field is a user-entered display estimate and does not establish an exchange rate. This demo is not a custodian and makes no escrow claim.
