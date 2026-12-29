# HTTP contract – v1

**Interactive reference:** `/docs` (Scalar). **Machine-readable spec:** `/openapi.json` or `docs/openapi.json`. Open `docs/reference.html` directly for an offline copy.

Base URL: `http://127.0.0.1:8787` for local development. Production uses HTTPS Worker endpoint. JSON request and response. Private routes require `Authorization: Bearer <accessToken>`.

| Method | Path | Request / response |
|---|---|---|
| GET | /health | Health / version |
| POST | /v1/auth/register | name, email, password → session or needsVerification |
| POST | /v1/auth/login | email, password → accessToken, refreshToken, expiresIn, user |
| POST | /v1/auth/refresh | refreshToken → refreshed session |
| POST | /v1/auth/logout | revoke session |
| GET | /v1/me | user and memberships (business, role) |
| POST | /v1/businesses | name, category, phone, address, city, logoUrl (optional) → membership |
| PATCH | /v1/businesses/:id | update name, phone, city, address, logoUrl (owner) |
| GET | /v1/businesses/:id/services | service list |
| POST | /v1/businesses/:id/services | name, unit, price (owner) |
| PATCH | /v1/businesses/:id/services/:serviceId | name, unit, price, active (owner) |
| GET | /v1/businesses/:id/orders | latest 200 orders |
| POST | /v1/businesses/:id/orders | customerName, customerPhone?, items [{serviceId,quantity}], paidAmount, note, clientRequestId (UUID) |
| PATCH | /v1/businesses/:id/orders/:orderId/status | status |
| PATCH | /v1/businesses/:id/orders/:orderId/payment | paidAmount (cumulative integer rupiah) |
| GET | /v1/businesses/:id/summary | orderCount, activeCount, onlineCount, todayCount, todayOrderValue (owner only), readyCount |
| GET | /v1/businesses/:id/team | members (owner) |
| POST | /v1/businesses/:id/team/invite | name → one-time code, expiresAt (owner) |
| POST | /v1/team/join | code → membership |
| GET | /v1/public/businesses/:slug | public business profile, active services |
| POST | /v1/public/businesses/:slug/orders | customerName, customerPhone, items, note, clientRequestId → trackingToken, code, total, status |
| GET | /v1/public/track/:token | fulfillment and payment status, total, businessName; no personal data |

Category: `laundry | shoe-care | car-wash | home-cleaning`.
Units: `kg | item | vehicle | visit`. Prices and payment are integer IDR; per-kg quantity may have up to three decimals, other units use integers.
Status transition: pending → received → processing → ready → completed. POS begins at received; guest order begins pending. Unpaid pending or received orders can be cancelled. Payment state: unpaid / partial / paid. Price calculation and role checks are enforceable server-side, not client-side.

Errors: `{"error":"..."}`; invalid input may include field issues. 401 requires valid session; 403 indicates no access; 409 conflict; 422 validation failure; 503 production public orders disabled. See src/contracts.ts and src/api.ts for exact validation.
