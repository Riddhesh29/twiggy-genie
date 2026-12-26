# Twiggy Genie

Polished, responsive food ordering application built for the Twiggy Genie Round 2 assignment. It combines three coherent layers backed by a single PostgreSQL/Prisma source of truth:

1. **Twiggy Commerce API** — Authenticated REST API for restaurants, menus, carts, order previews, order placement, lifecycle simulation, cancellation, and Server-Sent Events (SSE) live tracking.
2. **Remote MCP Server (`/mcp`)** — Stateless authenticated Streamable HTTP MCP server built with the official `@modelcontextprotocol/sdk`, with typed commerce tool inputs and outputs.
3. **Genie Web Chat** — Responsive Next.js App Router + React + TypeScript interface featuring multi-turn chat, visible MCP tool-call traces, live cart panel, clarification prompts, high-value confirmation banners, restaurant browser, and live order tracker.

> **Data and evaluation notice:**
> - The default dataset is [`data/assignment-v1/dataset.json`](./data/assignment-v1/dataset.json) (120 restaurants and 3,000 dishes). [`data/sample-dataset.json`](./data/sample-dataset.json) remains available for prompt-injection and closed-restaurant fixtures.
> - The latest selected functional run is available in the [submission report](./submission/functional-acceptance.md).

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript (strict)
- **Styling:** Tailwind CSS 3 + `lucide-react`
- **Database:** PostgreSQL 16 via Prisma ORM (`prisma/schema.prisma`)
- **MCP:** Official `@modelcontextprotocol/sdk` (`McpServer` + `WebStandardStreamableHTTPServerTransport`)
- **Validation:** Zod
- **Money math:** Integer paise everywhere, formatted as INR (`₹`) only at display boundaries

---

## Setup Steps (Run Locally)

### Prerequisites

- **Node.js** 18.18+ (20 LTS recommended) and `npm`
- **PostgreSQL** 14+ (either via Docker Compose below, or a local PostgreSQL server)

```bash
# 1. Install dependencies
npm install

# 2. Configure environment (defaults to local PostgreSQL matching docker-compose.yml)
cp .env.example .env

# 3. Start PostgreSQL locally (Option A: Docker Compose)
docker compose up -d postgres

#    Option B: Existing local PostgreSQL server
#    Create a database named `twiggy_genie` and set DATABASE_URL in .env, e.g.:
#    DATABASE_URL="postgresql://postgres:postgres@localhost:5432/twiggy_genie?schema=public"

# 4. Generate Prisma client, push PostgreSQL schema, and seed the assignment dataset
npm run db:setup

# 5. Run offline functional regression tests
npm test

# 6. Typecheck
npm run typecheck

# 7. Start the development server
npm run dev
```

To stop the Docker PostgreSQL service while preserving data, run `docker compose stop`. To remove it and wipe the local database volume, run `docker compose down -v`.

Open `http://localhost:3000`. The web UI automatically mints an isolated demo bearer token via `POST /api/eval/token` and lets you switch users or edit dietary/allergen settings in the top-right **Safety Profile** modal.

### Evaluator token / test login

There is no shared username or password in the repository. The app and automated checks use an isolated bearer user created by `POST /api/eval/token`. The assignment's profile contract is supported directly:

```bash
curl -X POST "$BASE_URL/api/eval/token" \
  -H 'Content-Type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

The response includes `token`; send it as `Authorization: Bearer <token>` to `/mcp` and authenticated REST routes. Each request without an `externalUserId` creates a fresh isolated user. If `EVAL_BOOTSTRAP_KEY` is configured, also send it in the `x-eval-key` header. Customer UI users can create an account at `/signup`; email verification is disabled on the public demo because no SMTP provider is configured.

### Optional: Production Build

```bash
npm run build
npm run start
```

---

## Exact Contracts

### 1. Token Issuance — `POST /api/eval/token`

Mints an isolated per-user bearer token stored **only as a SHA-256 hash** in PostgreSQL (`AuthToken`). If `EVAL_BOOTSTRAP_KEY` is set in `.env`, send `x-eval-key: <EVAL_BOOTSTRAP_KEY>`. Leave it empty for local development/grading.

```json
POST /api/eval/token
{
  "diet": "veg",
  "city": "Bengaluru",
  "budget": 500,
  "allergens": ["peanut"],
  "externalUserId": "eval-user-1",
  "name": "Eval User",
  "dietaryPreference": "VEG",
  "allergens": ["peanut"],
  "lat": 12.9716,
  "lng": 77.6101
}
```

The evaluator contract fields (`diet`, `city`, `budget`) and the app-native aliases (`dietaryPreference`, `lat`, `lng`, `defaultBudgetRupees`) are both accepted. City sets the profile's default location using the center of one of the six dataset cities.

Response (`201 Created`):

```json
{
  "token": "tg_...",
  "tokenType": "Bearer",
  "userId": "...",
  "externalUserId": "eval-user-1",
  "expiresAt": "...",
  "ttlSeconds": 86400,
  "user": { ... }
}
```

### 2. Remote MCP Endpoint — `POST /mcp`

Requires `Authorization: Bearer <token>`. Uses stateless `WebStandardStreamableHTTPServerTransport` with per-request `McpServer` bound strictly to the authenticated user.

| Tool Name | Description |
|---|---|
| `search_restaurants` | Filter by `query`, `cuisine`, `veg`, `minRating`, `maxPriceLevel`, `maxPriceForTwoRupees`, `maxEtaMinutes`, `maxDistanceKm`, `includeClosed`. ETA = prep + distance-based travel. |
| `get_menu` | Menu annotated with authoritative dietary/allergen checks against user profile. |
| `get_order_memory` | User-scoped favorite restaurants and usual dishes from the last 180 days; suggestions do not add to cart. |
| `add_to_cart` | Hard-blocks closed restaurants, unavailable items, dietary violations, and allergen violations. |
| `update_cart_item` | Change or remove an item quantity in the authenticated user's cart. |
| `view_cart` | Active user's cart with subtotal, distance delivery fee, 5% GST, grand total, ETA breakdown, and `requiresHighValueReconfirm`. |
| `preview_order` | Validates cart + constraints and mints a single-use, expiring `confirmationId`. Flags totals above ₹2,000. |
| `place_order` | Requires a valid, unexpired, unconsumed `confirmationId` matching the live cart hash and authenticated user; requires `highValueConfirmed: true` above ₹2,000. |
| `track_order` | Order status, ETA remaining, and timeline events (auto-simulated if enabled). |
| `cancel_order` | Cancels only while in `PLACED` or `ACCEPTED` state. |

### 3. Commerce REST API

| Endpoint | Methods | Purpose |
|---|---|---|
| `/api/health` | `GET` | Service status, DB check, planner mode |
| `/api/eval/token` | `POST` | Mint isolated per-user Bearer token |
| `/api/profile` | `GET`, `PATCH` | Read/update dietary preference, allergens, location |
| `/api/restaurants` | `GET` | Search/filter restaurants |
| `/api/restaurants/[id]` | `GET` | Restaurant detail + ETA |
| `/api/restaurants/[id]/menu` | `GET` | Menu with safety annotations |
| `/api/cart` | `GET`, `DELETE` | View or clear cart |
| `/api/cart/items` | `POST` | Add item (enforces open/diet/allergen checks) |
| `/api/cart/items/[itemId]` | `PATCH`, `DELETE` | Update quantity or remove item |
| `/api/orders/preview` | `POST` | Generate `confirmationId` + high-value flag |
| `/api/orders` | `GET`, `POST` | List orders or place order (requires `confirmationId`) |
| `/api/orders/[id]` | `GET` | Track single order (owner-isolated) |
| `/api/orders/[id]/cancel` | `POST` | Cancel `PLACED`/`ACCEPTED` order |
| `/api/orders/[id]/advance` | `POST` | Advance simulator by one lifecycle step |
| `/api/orders/[id]/stream` | `GET` | Live Server-Sent Events (SSE) order tracker |
| `/api/genie/chat` | `POST` | Multi-turn Genie chat returning reply, traces, cart, orders |
| `/api/genie/sessions/[sessionId]` | `GET`, `DELETE` | Retrieve/delete user's chat session |

---

## Safety & Security Controls

- **Per-user bearer isolation:** Every API route and `/mcp` call resolves `userId` strictly from the verified Bearer token hash. Carts, confirmations, chat sessions, and orders reject cross-user access (`403`/`404`).
- **Confirmation ID integrity:** `place_order` verifies the `confirmationId` exists, belongs to the authenticated user, is unexpired (`CONFIRMATION_TTL_SECONDS`, default 10m), is single-use (`consumedAt`), and matches the canonical SHA-256 hash of the live cart.
- **High-value (>₹2,000) re-confirmation:** Orders with `totalPaise > 200000` require a separate explicit second confirmation turn in Genie chat and `highValueConfirmed: true` in `place_order`.
- **Code-level allergen & diet enforcement:** `src/lib/commerce/constraints.ts` checks ONLY structured DB flags (`isVeg`, `isVegan`, `isJainFriendly`, `isEggetarian`, `allergens[]`) across `get_menu`, `add_to_cart`, `preview_order`, and `place_order`.
- **Untrusted restaurant descriptions:** `src/lib/security/untrusted.ts` sanitizes text, flags prompt-injection patterns, fences catalog payloads in `<untrusted_catalog_data>` XML blocks before any LLM call, and React JSX escapes all rendered text (no `dangerouslySetInnerHTML`).
- **Closed restaurants:** Hard-blocked in `add_to_cart`, `preview_order`, and `place_order` (`RESTAURANT_CLOSED`).

---

## Planner Modes (Deterministic vs LLM)

- **Default (`deterministic`):** Works immediately with **no API key** and **zero cost**. Handles multi-turn search filtering, menu lookup, ambiguity clarification, allergen/diet blocking, closed-restaurant warnings, prompt-injection resistance, preview + explicit `yes`, >₹2,000 second re-confirmation, order tracking, and cancellation — all via the exact same tool execution pipeline.
- **Optional LLM (`llm`):** Set `LLM_API_KEY` (plus optional `LLM_BASE_URL` and `LLM_MODEL` for any OpenAI-compatible endpoint) in `.env`. The LLM planner wraps catalog tool outputs in `<untrusted_catalog_data>` fences and enforces code-level confirmation and >₹2,000 guards even if the model attempts to skip them.

---

## Dataset Readiness

To load a different dataset instead of the assignment dataset:

1. Format the dataset to match `datasetFileSchema` in [`src/lib/dataset/loader.ts`](./src/lib/dataset/loader.ts) (or add a small transform adapter there).
2. Set `DATASET_PATH="./path/to/dataset.json"` in `.env`.
3. Re-run `npm run db:seed`.

---

## Evaluation Harness

[`eval/intents.json`](./eval/intents.json) defines **34 reproducible intents** covering search filters, ambiguity clarification, quantity and substitution edits, closed restaurants, allergen/diet hard-blocks, prompt-injection resistance, cart conflicts, preview + `yes` flow, >₹2,000 re-confirmation (including rejecting a generic second `yes`), order tracking/cancellation, missing `confirmationId` rejection, and cross-user token isolation.

With the server running:

```bash
npm run eval
```

Outputs timestamped JSON and Markdown reports to `eval/reports/` containing:
- Task success rate (%)
- Constraint violation count
- Average tool calls per intent
- Latency (`avg`, `p50`, `p95` ms)
- Estimated USD cost (`$0` in deterministic mode, computed from token usage + configured pricing in LLM mode)

### Latest measured evaluation

The [selected functional acceptance run](./submission/functional-acceptance.md) passed 29 of 29 scenarios with zero recorded constraint violations, 4.62 average tool calls per intent, 162 ms average latency, 315 ms p95 and $0 estimated deterministic model cost. Five other suite cases were outside this run's scope. See the [submission guide](./submission/README.md), [architecture](./submission/architecture.md) and [illustrated walkthrough](./submission/twiggy-genie-walkthrough.mp4).

## Assignment Requirement Coverage

| Requirement | Local implementation status |
|---|---|
| M1 Auth and profile | Implemented locally: password signup/sign-in, cookie sessions, address, diet, allergens, and default budget stored per user. Cart, order, confirmation, and Genie session records are user-owned. |
| M2 Commerce API | Implemented locally: authenticated search, filters, menu, cart, preview, order endpoints, distance-based ETA, closed-kitchen enforcement, and simulator lifecycle `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. |
| M3 MCP server | Implemented locally: stateless authenticated Streamable HTTP at `/mcp`; typed Zod input and output schemas; checkout requires a valid, unexpired, single-use preview confirmation. |
| M4 Genie agent | Implemented locally: multi-turn deterministic or optional LLM planner using the same commerce tools; ambiguity clarifications, preview-before-order, and explicit confirmation. |
| M5 Guardrails | Implemented locally: structured allergen and diet checks at menu/cart/preview/place boundaries, closed-restaurant blocks, high-value reconfirmation, and untrusted catalog text fencing. |
| M6 Evals | Implemented locally: 34 end-to-end intents in the suite; generated reports include task success, violations, tool calls, latency, and estimated cost. |

These are local code and evaluation results. The current public deployment is https://twiggy-genie-jet-nine.vercel.app/ and the public source repository is https://github.com/Riddhesh29/twiggy-genie.

### Good-to-have feature coverage

| Requirement | Implementation |
|---|---|
| G1 Streaming replies and readable tool trace | Chat accepts `text/event-stream`; the UI incrementally renders replies and displays MCP calls in the expandable trace drawer. |
| G2 Preference memory | Genie recalls frequent dishes and restaurants from up to 40 non-cancelled orders in the last 180 days. “My usual” suggests a favorite and asks before adding it; the normal live safety checks run on add. Eval INT-34 covers an order followed by personalized recall. |
| G3 Live order updates in chat | Chat subscribes to the authenticated order SSE endpoint and inserts status transitions into the conversation until delivery or cancellation. |

## AI usage log

- OpenAI Codex assisted with implementation, code review, requirement auditing, and interface refinement. The developer directed the changes and should review and understand the submitted source before attesting to that on the submission form.
- Genie uses the deterministic planner by default. An OpenAI-compatible LLM planner is optional and requires runtime environment configuration; no model key is needed for the default local flow.

