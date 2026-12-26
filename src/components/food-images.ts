import type { MenuItemDTO, RestaurantItem } from "./ui-utils";
import photos from "./dish-photos.json";
import illustrations from "./dish-illustrations.json";
import restaurantCovers from "./restaurant-covers.json";
import dosaCovers from "./dosa-covers.json";
import dosaDishes from "./dosa-dish-illustrations.json";
import catalogArt from "./catalog-food-art.json";
import coverDishes from "./restaurant-cover-dishes.json";

const photoMap = photos as Record<string, { src: string; credit: string }>;
const illustrationMap = illustrations as Record<string, string>;

function dishKey(name: string) {
  return name.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function fullDishKey(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function menuDishImage(item: Pick<MenuItemDTO, "id" | "name">) {
  const dosaImage = (dosaDishes as Record<string, string>)[fullDishKey(item.name)];
  if (dosaImage) return dosaImage;
  const key = dishKey(item.name);
  return photoMap[key]?.src ?? (catalogArt as Record<string, string>)[key] ?? illustrationMap[key] ?? "/food-illustrations/menu-item.svg";
}

export function dishPhotoCredit(name: string) {
  if ((dosaDishes as Record<string, string>)[fullDishKey(name)]) return undefined;
  return photoMap[dishKey(name)]?.credit;
}

export function restaurantCoverDescription(restaurant: Pick<RestaurantItem, "slug" | "name">) {
  const dish = (coverDishes as Record<string, string>)[restaurant.slug];
  return dish ? `${dish} illustration for ${restaurant.name}` : `Food at ${restaurant.name}`;
}

export function restaurantCoverImage(restaurant: Pick<RestaurantItem, "slug" | "name" | "cuisines">) {
  const assigned = (restaurantCovers as Record<string, string>)[restaurant.slug];
  if (assigned) return assigned;
  const cuisine = restaurant.cuisines.join(" ").toLowerCase();
  if (cuisine.includes("south indian")) {
    const index = [...restaurant.slug].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0) % dosaCovers.length;
    return dosaCovers[index].src;
  }
  const covers: [string, string][] = [
    ["south indian", "dosa"], ["biryani", "biryani"], ["hyderabadi", "biryani"],
    ["pizza", "pizza"], ["italian", "pizza"], ["healthy", "salad"], ["salad", "salad"],
    ["vegan", "salad"], ["chinese", "asian"], ["thai", "asian"], ["asian", "asian"],
    ["dessert", "dessert"], ["street food", "snack"], ["north indian", "curry"],
    ["cafe", "cafe"], ["beverage", "cafe"]
  ];
  const match = covers.find(([label]) => cuisine.includes(label));
  if (cuisine.includes("seafood")) return "/food-illustrations/fish-fry.svg";
  return `/food-covers/${match?.[1] ?? "meal"}.jpg`;
}

export function restaurantCoverCredit(restaurant: Pick<RestaurantItem, "slug" | "name" | "cuisines">) {
  const src = restaurantCoverImage(restaurant);
  return dosaCovers.find((cover) => cover.src === src);
}

