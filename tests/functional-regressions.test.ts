import assert from "node:assert/strict";
import { test } from "node:test";
import sample from "../data/sample-dataset.json";
import { addToCart, getMenu, searchRestaurants } from "../src/lib/commerce/service";
import { runDeterministicGenieTurn } from "../src/lib/genie/deterministic-planner";
import { prisma } from "../src/lib/prisma";
import type { AuthenticatedUser } from "../src/lib/security/auth";

// In-memory catalog fixtures keep these tests independent of the live database.
const restaurants = sample.restaurants.map((r) => ({
  ...r, id: r.slug, cuisinesJson: JSON.stringify(r.cuisines),
  menuItems: r.menu.map((item, index) => ({
    ...item, id: item.externalSku ?? `${r.slug}-${index}`,
    externalSku: item.externalSku ?? null, allergensJson: JSON.stringify(item.allergens)
  }))
}));
const user: AuthenticatedUser = {
  id: "fixture", externalId: "fixture", email: null, name: "Fixture", authType: "eval",
  emailVerifiedAt: null, dietaryPreference: "ANY", allergens: [], defaultAddress: "Bengaluru",
  defaultBudgetPaise: 50000, lat: 12.9716, lng: 77.6101, tokenId: "fixture", tokenLabel: "fixture"
};

Object.defineProperty(prisma, "restaurant", { configurable: true, value: {
  findMany: async () => [...restaurants, { ...restaurants[0], id: "far", slug: "far", lat: 28.6, lng: 77.2 }],
  findFirst: async (args: { where: { OR: Array<{ id?: string; slug?: string }> } }) => {
    const id = args.where.OR[0].id;
    return restaurants.find((r) => r.id === id || r.slug === id) ?? null;
  }
} });

test("mixed-cuisine menus retain every catalog dish", async () => {
  const wok = await getMenu(user, "bamboo-wok-express");
  assert.ok(wok.items.some((i) => i.name === "Pad Thai with Crushed Peanuts"));
  assert.ok(wok.items.some((i) => i.name === "Thai Green Curry with Jasmine Rice"));
  const pizza = await getMenu(user, "forno-milano-pizzeria");
  assert.ok(pizza.items.some((i) => i.name === "Truffle Mushroom Party Pack"));
  assert.equal(pizza.items.length, 3);
});

test("distance filtering is reflected in search results and metadata", async () => {
  const result = await searchRestaurants(user, { maxDistanceKm: 25 });
  assert.equal(result.filtersApplied.maxDistanceKm, 25);
  assert.ok(result.restaurants.length > 0);
  assert.ok(result.restaurants.every((r) => r.distanceKm <= 25));
  assert.ok(!result.restaurants.some((r) => r.id === "far"));
});

test("regional dish names still clarify across restaurants", async () => {
  const result = await runDeterministicGenieTurn(user, "Add Hyderabadi Chicken Dum Biryani", {});
  assert.ok(result.clarificationOptions.length >= 2);
  assert.ok(!result.toolTraces.some((t) => t.tool === "add_to_cart"));
});

test("high-value preview asks for the separate confirmation", async () => {
  const result = await runDeterministicGenieTurn(user, "yes", { pendingConfirmation: {
    confirmationId: "fixture", totalPaise: 250000, totalFormatted: "₹2,500",
    restaurantName: "Fixture", expiresAt: "2099-01-01T00:00:00Z",
    requiresHighValueReconfirm: true, stage: "AWAITING_FIRST_YES"
  } });
  assert.equal(result.nextState.pendingConfirmation?.stage, "AWAITING_HIGH_VALUE_CONFIRM");
  assert.ok(result.reply.includes("CONFIRM HIGH VALUE"));
});

test("declared allergens prevent adding a dish", async () => {
  const restaurant = restaurants.find((r) => r.slug === "bamboo-wok-express")!;
  const item = restaurant.menuItems.find((i) => i.name === "Pad Thai with Crushed Peanuts")!;
  Object.defineProperty(prisma, "menuItem", { configurable: true, value: {
    findUnique: async () => ({ ...item, restaurant: { ...restaurant, isOpen: true } })
  } });
  await assert.rejects(
    () => addToCart({ ...user, allergens: ["peanut"] }, { menuItemId: item.id }),
    (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "ALLERGEN_VIOLATION"
  );
});
