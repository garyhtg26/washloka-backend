# Washloka API

Shared backend for Washloka Business (React Native/Expo), the future owner web portal and customer storefront. TypeScript / Hono, built for Cloudflare Workers + Supabase Auth / PostgreSQL.

## Start locally

Requires Node.js 22+.

```sh
npm ci
npm run dev
```

Local address: `http://127.0.0.1:8787`. `GET /health` checks the development service.
This is **development only**, with synthetic seed data and local JSON persistence under `.data/demo.json` (ignored by Git). Sessions reset on process restart. Do not use real customer data in this mode.

| Demo role | Email | Password |
|---|---|---|
| Owner | owner@demo.washloka.local | WashlokaDemo2026! |
| Staff | staff@demo.washloka.local | WashlokaDemo2026! |

For physical-device testing on a trusted LAN: `HOST=0.0.0.0 npm run dev`. Use your Mac LAN IP in the mobile app. Do not expose the development API to the Internet.

```sh
npm run typecheck
npm test
```

Tests cover signup, session rotation, business creation, service prices, POS orders, payment, online order tracking, tenant segregation and staff permissions. See `docs/API.md`.

## Interactive API documentation

With the local API running:

| URL | Purpose |
|---|---|
| http://127.0.0.1:8787/docs | Scalar: searchable API reference, code examples, and interactive Test Request |
| http://127.0.0.1:8787/openapi.json | OpenAPI 3.0.3 JSON for Postman, SDK generation and other tooling |
| http://127.0.0.1:8787/docs/offline | No-JavaScript fallback reference |

You can also open `docs/reference.html` directly in a browser (no backend or Internet required). The checked-in `docs/openapi.json` is the local-development spec.

### Try your first request

1. Open Authentication → Masuk.
2. Use the local seeded demo owner credentials (or register an account), click **Test Request**, and copy the returned accessToken.
3. Set Bearer authentication for private requests; call GET /v1/me. Replace placeholder business, service and order IDs in the examples with real IDs from the local API responses.
4. Browse Services and Orders & POS.

Request schemas are generated from the validation schemas in `src/contracts.ts`. Operation metadata, response models and examples live in `src/openapi.ts`. Whenever a route or contract changes, run:

```sh
npm run docs:generate
npm run typecheck
npm test
```

The interactive development UI loads a pinned Scalar bundle from jsDelivr (Internet required); the offline reference and OpenAPI JSON do not. Only use synthetic development credentials in Scalar. Test requests use the current API origin, not an external proxy. Auth persistence is disabled. In production the docs are disabled by default; setting `DOCS_ENABLED=true` serves only the read-only, no-JavaScript reference and the JSON spec. Review access and self-host the interactive renderer before enabling any live API client.

## Cloud deployment (initial staging)

1. Create a **new** Supabase project; enable email/password Auth and configure verification/SMTP.
2. Review/apply `supabase/migrations/202612290001_washloka_core.sql` in a staging database, then test all RPC paths and RLS/tenant isolation. On 29 December 2026 the migration was applied successfully in the original Ireland project and the replacement Singapore project. Core RPC and isolation tests passed in an isolated PGlite PostgreSQL database.
3. Create Cloudflare Worker and configure the actual origin list in `wrangler.jsonc`.
4. Copy `.dev.vars.example` to `.dev.vars` for Wrangler local development; supply actual staging credentials only locally. Keep service-role credentials exclusively in Worker secrets.
5. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` using Wrangler secrets. Set Cloudflare WAF/rate limits, public order abuse protection, logging, monitoring and backups. Ensure HTTPS, session lifecycle, deletion/retention and privacy requirements are met.
6. Test the Worker with staging credentials before deploying. Commands: `npm run cloudflare:dev` / `npm run deploy` (Wrangler can be installed/pinned when network is available). Guest order submission is disabled in production until abuse protection is ready (`PUBLIC_ORDERS_ENABLED=false`).

Both environments use the same API contract. Local mode is a development repository implementation; Supabase mode authenticates the token, then calls a tenant-scoped service-role-only PostgreSQL function. No service role key is ever sent to the mobile client.

## Washloka cloud staging — 29 December 2026

- Cloudflare Worker: [washloka-api](https://washloka-api.washloka-official.workers.dev/health)
- Read-only developer reference: [API docs](https://washloka-api.washloka-official.workers.dev/docs)
- Supabase: active project `washloka-asia` (`nyncqnaymfoaomriktgd`), free tier, Southeast Asia (Singapore), `ap-southeast-1`. On 29 December 2026, the original Ireland project (`tstddkvrtgkuyjskmtfi`) was confirmed to contain no Washloka data, Auth users or storage objects. Its schema was recreated in Singapore, and the Worker's project URL, publishable key and encrypted secret were switched. The original project remains intact as a fallback.
- Supabase's modern publishable and secret API keys are configured in the Worker's Production environment; secret key is encrypted and never present in this repository. Do not copy a secret into any frontend. Preview environments deliberately have no database secrets.
- `keep_vars: true` preserves dashboard runtime bindings on later Wrangler deployments. Keep public/online order submission disabled. Local Expo web origins are temporarily allowed for testing; remove them before launch.
- Verified: six Supabase tables visible after the Singapore migration; Worker public /health; public missing-business request reached the new project's live RPC and returned the expected business-not-found message; /v1/me rejected missing authentication; /docs rendered read-only. Local tests also cover Auth header construction and role/tenant isolation. A successful real sign-in and physical-device E2E order are still required; no real users or orders were created.
- Cloudflare quick editor may show static JavaScript analysis diagnostics for the minified generated bundle even though deployment succeeded. The repository's TypeScript check and tests are authoritative for source validation.

## Product decisions for 0.1.0

- One account belongs to one business/outlet; owner can add a single employee on Free, five on proposed Business. Subscription collection, upgrade and multi-outlet billing are not implemented.
- Public categories: laundry, shoe care, car wash, home cleaning.
- POS and online orders have independent fulfillment and payment states. The server derives price and total from the service catalog. Line-item price snapshots remain unchanged after price edits. No refund or decrease-payment flow yet.
- Daily figure is **order value**, not received cash or recognized revenue.
- Non-owner staff can operate POS and orders, not modify services, invite staff or see aggregate order value.
- Guest order/profile/tracking endpoints exist; customer-facing app and payment gateway later.
- Optional logo is an HTTPS URL for now; actual storage/upload integration remains a follow-up.
