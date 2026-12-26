# Twiggy Genie submission

## Public demo

- **Live app:** https://twiggy-genie-jet-nine.vercel.app/
- **Judge access:** The app is public. Create an account to try the customer UI; email verification is disabled for this demo because no SMTP provider is configured.
- **Repository:** https://github.com/Riddhesh29/twiggy-genie

## Deliverables

- [Illustrated walkthrough](./twiggy-genie-walkthrough.mp4) — 30 seconds, 1280 × 720. This is a narrated-by-text illustration of the product flow, not a screen recording.
- [Functional acceptance report](./functional-acceptance.md) and [machine-readable results](./functional-acceptance.json).
- [Project README](../README.md) — local setup, API contracts and assignment coverage.

## Demonstration

Start the app using the setup instructions in the project README. Open http://localhost:3000.

1. Browse restaurants and filter by cuisine, price or delivery time. Open a menu and compare the dish illustrations, prices and listed allergens.
2. Ask Genie to find vegetarian South Indian food nearby. Answer any clarification prompt and add a suggested dish.
3. Change the quantity in the cart. Ask Genie to preview the order and review the itemized total.
4. Confirm the order. For a high-value order, complete the additional confirmation when prompted.
5. Follow the simulated order timeline. Cancel while the order is in an eligible state.

## Feature coverage

| Area | Included |
| --- | --- |
| Catalog | 120 restaurants and 3,000 dishes, restaurant covers and dish-specific artwork |
| Discovery | Restaurant search, filters, menu details and delivery estimates |
| Genie | Multi-turn conversation, clarification, visible tool activity and order preferences |
| Cart | Quantity editing, itemized fees and totals, dietary and allergen constraints |
| Checkout | Order preview, confirmation and high-value confirmation |
| Fulfillment | Simulated status progression, live tracking and eligible cancellation |
| Integration | REST commerce API, remote MCP endpoint, PostgreSQL and Prisma |

## Acceptance results

The selected functional run on December 26, 2026 passed 29 of 29 scenarios with zero recorded constraint violations. Average latency was 162 ms and p95 was 315 ms in this local run. The deterministic planner incurred no model API cost. Five other suite cases were outside this run's scope. Results are local measurements and may vary elsewhere.

The offline regression tests, TypeScript check and production build also passed. Lint completed with three image warnings. A separate live lifecycle check covered preview, placement, streaming progress and cancellation.

## Walkthrough timestamps

| Time | Scene |
| --- | --- |
| 0–5 s | Product overview |
| 5–10 s | Restaurant discovery |
| 10–15 s | Dish artwork and menu details |
| 15–20 s | Genie conversation |
| 20–25 s | Order preview |
| 25–30 s | Tracking |

The public production deployment is built from the latest `main` commit. The free Prisma Postgres database is initialized and seeded during deployment.
