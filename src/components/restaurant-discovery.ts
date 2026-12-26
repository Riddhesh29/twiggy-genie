import type { RestaurantItem } from "./ui-utils";

export type RestaurantSort = "recommended" | "rating" | "eta" | "price";

export function discoverRestaurants(
  restaurants: RestaurantItem[],
  sort: RestaurantSort,
  savedIds?: ReadonlySet<string>
): RestaurantItem[] {
  const list = savedIds ? restaurants.filter((restaurant) => savedIds.has(restaurant.id)) : [...restaurants];
  if (sort === "rating") return list.sort((a, b) => b.rating - a.rating || a.etaMinutes - b.etaMinutes);
  if (sort === "eta") return list.sort((a, b) => a.etaMinutes - b.etaMinutes || b.rating - a.rating);
  if (sort === "price") return list.sort((a, b) => a.avgPriceForTwoPaise - b.avgPriceForTwoPaise || b.rating - a.rating);
  return list;
}
