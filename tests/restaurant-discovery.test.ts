import test from "node:test";
import assert from "node:assert/strict";
import { discoverRestaurants } from "../src/components/restaurant-discovery";
import type { RestaurantItem } from "../src/components/ui-utils";

const restaurants = [
  { id: "a", rating: 4.2, etaMinutes: 30, avgPriceForTwoPaise: 40000 },
  { id: "b", rating: 4.8, etaMinutes: 40, avgPriceForTwoPaise: 30000 },
  { id: "c", rating: 4.5, etaMinutes: 20, avgPriceForTwoPaise: 50000 }
] as RestaurantItem[];

test("discovery sorts by rating, ETA and price", () => {
  assert.deepEqual(discoverRestaurants(restaurants, "rating").map(r => r.id), ["b", "c", "a"]);
  assert.deepEqual(discoverRestaurants(restaurants, "eta").map(r => r.id), ["c", "a", "b"]);
  assert.deepEqual(discoverRestaurants(restaurants, "price").map(r => r.id), ["b", "a", "c"]);
});

test("saved view filters and sorts without changing the catalog", () => {
  assert.deepEqual(discoverRestaurants(restaurants, "rating", new Set(["a", "c"])).map(r => r.id), ["c", "a"]);
  assert.deepEqual(discoverRestaurants(restaurants, "recommended", new Set()).map(r => r.id), []);
  assert.deepEqual(restaurants.map(r => r.id), ["a", "b", "c"]);
});
