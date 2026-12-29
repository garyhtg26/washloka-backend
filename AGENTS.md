# Washloka API
- TypeScript, Hono, Cloudflare Workers and Supabase. Node 22+ for local tests.
- Use npm ci, npm run typecheck, npm test. Developer API: npm run dev.
- Preserve /v1 HTTP contracts; keep mobile API types aligned when modifying them.
- Never expose Supabase service-role secrets. Every business operation must check membership; owner-only mutations must enforce owner role on the server. Preserve RLS and service-role-only RPC boundaries.
- Server computes prices and validates status/payment changes. Use idempotency keys on create order. Keep the local and production repositories behaviorally aligned.
- No real PII in local demo; no .env, .dev.vars or .data committed. Review and test SQL in a staging Supabase database before production deploy.
- Do not deploy or push without an explicit user request.

- Update src/openapi.ts when adding/changing operations or response contracts; requests are generated from Zod. Run npm run docs:generate, npm run typecheck and npm test. Scalar is interactive only for local synthetic data; production docs are opt-in and read-only.
