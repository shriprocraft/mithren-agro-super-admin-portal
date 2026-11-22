# Mithren Agro — Super Admin Panel

The Super Admin frontend for the Mithren Agro organic fruits and vegetables multi-vendor
marketplace. It covers the full administrative surface defined in
`ORGANIC_AGRICULTURE_MARKETPLACE_SUPER_ADMIN_SCOPE.md` and
`ORGANIC_AGRICULTURE_MARKETPLACE_SUPER_ADMIN_FRONTEND_DEVELOPMENT_GUIDE.md`: dashboard, customers,
sellers and approvals, products and approvals, categories, orders, payments, refunds, commissions,
settlements, delivery, promotions, reviews, support, content, reports, staff and permissions, audit
logs, and settings.

It also includes an **Investment management** area (`/admin/investments/*`) for Mithren Agro's
agricultural investment programme: six sectors with two illustrative projects each, the five
standard contribution plans (₹1,000 – ₹1,00,000; no custom plan), investors and applications,
participations, project allocations, contribution verification, returns and payouts, documents,
reports, an audit trail and versioned business rules. Financial rules that are not approved show
**Needs clarification**. See `docs/INVESTMENT_MODULE.md`.

**Marketplace pages use the live Super Admin API** (`/api/v1/admin` in `mithren-agro-backend`, Phases 1–3):
sign-in, dashboard, customers, sellers, products, categories, orders, payments, refunds, reviews,
support, staff, settings, reports, audit logs, commissions, settlements, delivery, promotions and
content. Every change is made by the server, which checks the admin session and records it in the
audit log.

**The investment module is still a browser demo** (Phase 4 has no API yet): its records are fictional,
its actions are simulated in this browser, and its pages are labelled "Demo data".

It is a separate application from the customer storefront (`mithren-agro-customer`). It shares the
storefront's brand identity: the finalized logo set (`public/Mithren_Agro_Logos`), the Modern Sage palette and the Montserrat / Playfair Display typography (see
`docs/DESIGN_TOKENS.md`).

## Technology

Next.js 16.4 (App Router, Turbopack) · React 19.3 · TypeScript (strict) · Tailwind CSS 4 ·
Radix UI primitives · Lucide icons · Recharts · Vitest + Testing Library · Playwright.

## Prerequisites

- Node.js 20.9 or later (developed with Node 24) and npm.
- For end-to-end tests: Google Chrome installed locally. Playwright uses the `chrome` channel, so no
  browser download is needed.

## Install and run

Point the portal at the backend with `NEXT_PUBLIC_ADMIN_API_URL` (the API's origin, no path and no
trailing slash). Copy `.env.example` to `.env.local` and edit it, or set the variable in Vercel. It is
inlined at build time, so rebuild after changing it.

```bash
npm install
npm run dev          # http://localhost:3100  (opens on /admin → redirected to /admin/login)
```

The backend must allow the portal's origin (its `CORS_ORIGINS` / `EXTRA_CORS_ORIGINS`), because every
change is checked against the Origin header.

**Production (Vercel).** Outside development the backend only issues a `Secure`, `SameSite=Lax`,
host-only `__Host-` session cookie, which a browser won't send cross-site. So in production the portal
proxies its own API calls:

- `NEXT_PUBLIC_ADMIN_API_URL` is the portal's own origin, e.g. `https://mithren-agro-super-admin-portal.vercel.app`.
- `BACKEND_ORIGIN` (server-side only) is the backend's origin. `next.config.ts` then rewrites
  `/api/v1/admin/*` and `/static/uploads/*` to it, so the browser only ever talks to the portal.
- Both are read at build time, so redeploy after changing either.

Production build:

```bash
npm run build
npm run start        # http://localhost:3100
```

## Quality checks and tests

```bash
npm run lint         # ESLint (Next core-web-vitals + TypeScript rules)
npm run typecheck    # next typegen && tsc --noEmit
npm test             # Vitest unit and component tests
npm run test:e2e     # Playwright; starts `npm run start` itself (build first), or set E2E_BASE_URL
npm run check        # lint + typecheck + unit tests + build
```

See `docs/TESTING.md` for the results of the last run.

## Sign-in

Sign in with an admin account created on the backend (`scripts/create_super_admin.py`); there is no
public registration. The server keeps the session:

- The session is an HttpOnly cookie (`mg_session_admin`) that JavaScript can't read. It ends after
  30 minutes without activity or 12 hours in total; the portal then sends you back to sign in.
- Every change (POST, PATCH, PUT, DELETE) sends the `X-CSRF-Token` returned at sign-in. The token is
  kept in memory only, and a reload fetches it again from `GET /admin/auth/me`.
- Only an active Super Admin can use the portal. Several wrong passwords lock the account for 15
  minutes. "Forgot password?" explains that resets are done by the platform team.
- Contact details (emails, phone numbers, document and bank numbers) arrive masked from the API.

## Investment demo data and persistence

- This applies to the investment module only. Fixtures live in `src/lib/mock/fixtures`. Orders, sub-orders, payments, refunds, commission
  records and settlements are generated deterministically, so values never change between loads.
- Dates are relative to a fixed demo reference date, **28 Oct 2026**. "Last 30 days" always means
  the 30 days up to that date.
- Your changes (approvals, refunds, edits…) persist in this browser's `localStorage` across reloads
  and tabs. They are never sent anywhere.
- **Reset:** Settings → *Reset investment demo data* restores the original records. Clearing the site's
  storage has the same effect.
- Browser storage is not a database and is not secure. The audit log kept there is not tamper-proof.

## Unspecified business rules

The source documents leave many rules undefined: GMV and net-sales formulas, commission rates,
settlement eligibility, refund eligibility, the low-stock threshold, the permission matrix, tax, and
more. The app shows **Needs clarification** instead of inventing them. The full list is in
`docs/NEEDS_CLARIFICATION.md`.

## Documentation

| File | Contents |
|---|---|
| `docs/INVESTMENT_MODULE.md` | Investment routes, data model, safeguards, transaction states |
| `docs/REQUIREMENTS_TRACEABILITY.md` | Every source requirement → implementation → status → tests |
| `docs/NEEDS_CLARIFICATION.md` | Open business questions and how the demo behaves meanwhile |
| `docs/ARCHITECTURE.md` | Structure, data layer, state, auth, UI patterns |
| `docs/DESIGN_TOKENS.md` | Brand asset and token mapping from the customer storefront |
| `docs/TESTING.md` | Tests executed, commands and actual results |
| `docs/IMPLEMENTATION_PROGRESS.md` | Stage status, remaining work, next steps |
| `docs/IMAGE_CREDITS.md` | Image provenance |
