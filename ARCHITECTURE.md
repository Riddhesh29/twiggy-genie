# Twiggy Genie — Architecture Overview

## System Diagram

```mermaid
flowchart TB
  User["User / Eval Harness"] --> UI["Genie Web UI (Next.js Client)"]
  User --> ExtMCP["External MCP Client"]
  User --> EvalAPI["POST /api/eval/token"]

  UI --> ChatAPI["POST /api/genie/chat"]
  UI --> RestAPI["Twiggy Commerce REST API (/api/*)"]
  UI --> SSE["GET /api/orders/[id]/stream (SSE)"]
  ExtMCP --> MCPRoute["POST /mcp (Streamable HTTP)"]

  ChatAPI --> Orch["Genie Orchestrator"]
  Orch --> Planner["LLM Planner (optional) / Deterministic Planner"]
  Planner --> ToolDispatch["Shared MCP Tool Executor"]

  MCPRoute --> Auth["Bearer Token Auth (SHA-256 hash lookup)"]
  RestAPI --> Auth
  ChatAPI --> Auth
  SSE --> Auth
  EvalAPI --> AuthStore["PostgreSQL AuthToken Table"]

  ToolDispatch --> Service["Commerce Domain Service"]
  RestAPI --> Service
  SSE --> Service

  Service --> Geo["Geo / ETA / Delivery Fee"]
  Service --> Constraints["Diet & Allergen Guard (Code)"]
  Service --> Untrusted["Untrusted Data Sanitizer & Fencer"]
  Service --> Simulator["Order Lifecycle Simulator"]
  Service --> Prisma["Prisma ORM (PostgreSQL)"]
  Prisma --> DB[("PostgreSQL (twiggy_genie)")]
```

---

## Three Coherent Layers

### 1. Twiggy Commerce API (`src/app/api/**` + `src/lib/commerce/**`)
All business logic lives once in `src/lib/commerce/service.ts` so REST, MCP, and Genie chat never drift:
- **Search & ETA (`geo.ts`):** Haversine distance × urban road factor (1.28×) divided by `DELIVERY_SPEED_KMH` (default 22 km/h) plus dispatch buffer (default 4 min), added to authoritative restaurant prep time.
- **Constraints (`constraints.ts`):** Hard-checks `ANY | VEG | VEGAN | JAIN | EGGETARIAN` and normalized allergen tokens (`peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `egg`, `shellfish`, `sesame`) against structured DB fields only.
- **Money:** Stored and calculated strictly in integer paise (`pricePaise`, `subtotalPaise`, `deliveryFeePaise`, `taxPaise` at 5% GST, `totalPaise`).
- **Closed Restaurant Policy:** `addToCart`, `previewOrder`, and `placeOrder` reject any restaurant with `isOpen === false` (`RESTAURANT_CLOSED`, HTTP 409).
- **Order Lifecycle & Simulator (`simulator.ts`):**
  ```
  PLACED → CONFIRMED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
    │          │
    └────┬─────┘
         ▼
     CANCELLED  (allowed only in PLACED or CONFIRMED)
  ```
  Active orders with `autoSimEnabled: true` advance deterministically based on elapsed time relative to `ORDER_SIM_STEP_SECONDS`. Users can also trigger a single step manually via `POST /api/orders/[id]/advance`. Live updates stream over SSE at `GET /api/orders/[id]/stream`.

### 2. Remote MCP Server (`src/app/mcp/route.ts` + `src/lib/mcp/server.ts`)
- Built with `@modelcontextprotocol/sdk` (`McpServer` + `WebStandardStreamableHTTPServerTransport`).
- Runs **statelessly** (`sessionIdGenerator: undefined`, `enableJsonResponse: true`) so every `POST /mcp` request creates a fresh `McpServer` bound strictly to the authenticated `user` resolved from `Authorization: Bearer <token>`.
- Exposes all 8 required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`. It also exposes `update_cart_item` and `get_order_memory` for quantity edits and preference memory.
- Domain errors return structured JSON payloads with `isError: true`.

### 3. Genie Web Chat & Planner (`src/lib/genie/**` + `src/components/**`)
- **Orchestrator (`orchestrator.ts`):** Persists multi-turn `ChatSession` and `ChatMessage` (including serialized `traceJson`) scoped strictly to `user.id`.
- **Two planners behind the same contract:**
  - `deterministic-planner.ts` — default zero-cost planner handling natural-language filters, menu inspection, ambiguity clarification, cart preview, explicit `yes`, >₹2,000 second re-confirmation, order tracking/cancellation, and prompt-injection resistance.
  - `llm-planner.ts` — OpenAI-compatible tool-calling loop activated when `LLM_API_KEY` is configured. Enforces XML fencing (`<untrusted_catalog_data>`) on catalog responses and code-level confirmation guards before executing `place_order`.
- **UI (`src/components/**`):** Responsive three-pane layout on desktop (tabbed on mobile):
  - `ChatPanel.tsx` + `ToolTraceDrawer.tsx` — multi-turn chat, expandable MCP tool traces, inline clarification chips, and confirmation banners.
  - `CartPanel.tsx` — live cart synced after every turn with ETA, tax/delivery breakdown, and >₹2,000 warning.
  - `RestaurantBrowser.tsx` — filterable catalog showing closed status, allergen badges, and untrusted-description warnings.
  - `OrderTracker.tsx` — live SSE stream, progress bar, timeline, simulator step trigger, and cancel button.
  - `ProfileModal.tsx` — diet/allergen settings and isolated user-switching via `POST /api/eval/token`.

---

## Confirmation State Machine

```mermaid
stateDiagram-v2
  [*] --> CartActive: add_to_cart
  CartActive --> PreviewIssued: preview_order (mints expiring confirmationId)
  PreviewIssued --> CartActive: user says "no" / expires / cart modified
  PreviewIssued --> OrderPlaced: user says "yes" AND total <= ₹2,000
  PreviewIssued --> HighValueWait: user says "yes" AND total > ₹2,000
  HighValueWait --> CartActive: user says "no"
  HighValueWait --> OrderPlaced: second explicit confirm (highValueConfirmed=true)
  OrderPlaced --> [*]
```

Confirmation invariants verified inside `placeOrder`:
1. `confirmationId` is required and must exist in `OrderConfirmation`.
2. `confirmation.userId === user.id` (cross-user access returns `403 FORBIDDEN`).
3. `confirmation.consumedAt === null` (single-use atomic check inside `prisma.$transaction`).
4. `confirmation.expiresAt > now` (`CONFIRMATION_TTL_SECONDS`, default 600s).
5. `liveCartHash === confirmation.cartHash` (blocks post-preview tampering).
6. If `requiresHighValueReconfirm === true` (`totalPaise > 200000`), `highValueConfirmed === true` is mandatory.
7. Restaurant open status and item dietary/allergen constraints are re-verified right before placing.

---

## Security & Trust Boundaries

| Boundary | Enforcement Mechanism |
|---|---|
| **Authentication & Isolation** | Opaque bearer tokens generated with `crypto.randomBytes(24)`, stored only as SHA-256 hashes in `AuthToken`. All queries filter by `user.id`. |
| **Untrusted Catalog Data** | Restaurant & menu descriptions are stripped of control chars, checked for prompt-injection phrases (`src/lib/security/untrusted.ts`), flagged visually, fenced in `<untrusted_catalog_data>` for LLMs, and rendered strictly as escaped text in React. |
| **Dietary / Allergen Safety** | Enforced deterministically in `src/lib/commerce/constraints.ts` using structured DB columns — never inferred from free text. |
| **Eval Token Minting** | Optionally guarded by `EVAL_BOOTSTRAP_KEY` using `crypto.timingSafeEqual`. |

---

## Data Layer & PostgreSQL Notes

The schema targets PostgreSQL (`provider = "postgresql"` in `prisma/schema.prisma`) while keeping portable string-serialized columns for maximum compatibility with the existing service and seed code:
- Array fields (`cuisinesJson`, `allergensJson`, `traceJson`) are stored as JSON strings and normalized on read/write.
- Enum-like fields (`dietaryPreference`, `status`, `spiceLevel`) are stored as `String` and validated with Zod at API/MCP/loader boundaries.
- `prisma/seed.ts` is fully idempotent (`upsert` by `slug` and `[restaurantId, name]`) and reads from `DATASET_PATH` or falls back to `./data/sample-dataset.json` (synthetic sample fixtures).
- Local PostgreSQL can be started with `docker compose up -d postgres` (see `docker-compose.yml`).

### Core data model and trade-offs

- `User` owns one active `Cart`, bearer tokens, chat sessions, order confirmations, and `Order` records. Ownership is enforced in service queries, not only in the UI.
- `Restaurant` owns `MenuItem` records. Cart and order items reference menu items and retain quantities and kitchen notes.
- `OrderConfirmation` stores the user, expiring confirmation ID, total snapshot, and cart hash used by the single-use placement check.
- PostgreSQL is the single source of truth so REST, MCP, and Genie share identical safety and checkout behavior. Several arrays are stored as JSON strings to keep the current loader and service portable; this keeps schema setup simple but gives up native array queries and some database-level validation.
- Delivery ETA is a deterministic estimate from prep time and distance. The simulator makes order progression reproducible; it does not claim live courier GPS or traffic data.
