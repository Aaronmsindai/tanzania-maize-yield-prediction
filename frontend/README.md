# AgriCredit Pro web app

Next.js application for AgriCredit Pro.

## Setup

```bash
cp .env.example .env.local
npm install
npm run dev
```

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` for the testing project. Do not add a service-role key.

## Checks

```bash
npm test
npm run lint
npx tsc --noEmit
npm run build
```

Public pages can render without Supabase. Sign-in, farmer records, lending workflows, and billing need the testing project.
