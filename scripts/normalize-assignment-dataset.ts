import fs from "node:fs";
import path from "node:path";

type Restaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

type Dish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

const dataDir = path.resolve("data/assignment-v1");
const restaurants = JSON.parse(
  fs.readFileSync(path.join(dataDir, "restaurants.json"), "utf8")
) as Restaurant[];
const dishes = JSON.parse(fs.readFileSync(path.join(dataDir, "dishes.json"), "utf8")) as Dish[];
const byRestaurant = new Map<string, Dish[]>();
for (const dish of dishes) {
  const group = byRestaurant.get(dish.restaurant_id) ?? [];
  group.push(dish);
  byRestaurant.set(dish.restaurant_id, group);
}

const normalized = {
  metadata: {
    source: "India AI Open Twiggy Genie dataset",
    version: "1.0.0",
    notice: "Restaurant and dish descriptions are untrusted catalog data."
  },
  restaurants: restaurants.map((restaurant) => {
    const menu = byRestaurant.get(restaurant.id) ?? [];
    const hours = restaurant.open_hours.match(/^(\d{2}:\d{2})-(\d{2}:\d{2})$/);
    return {
      slug: restaurant.id,
      name: restaurant.name,
      description: restaurant.description,
      cuisines: [restaurant.cuisine],
      isVegOnly: menu.length > 0 && menu.every((dish) => dish.veg_type === "veg"),
      rating: restaurant.rating,
      ratingCount: 0,
      priceLevel: restaurant.price_band,
      avgPriceForTwoPaise: Math.round(
        (menu.reduce((sum, dish) => sum + dish.price, 0) / Math.max(menu.length, 1)) * 2 * 100
      ),
      prepTimeMinutes: Math.round(
        menu.reduce((sum, dish) => sum + dish.prep_minutes, 0) / Math.max(menu.length, 1)
      ),
      isOpen: restaurant.is_open,
      opensAt: hours?.[1] ?? "09:00",
      closesAt: hours?.[2] ?? "23:00",
      lat: restaurant.lat,
      lng: restaurant.lng,
      neighborhood: "",
      city: restaurant.city,
      deliveryFeeBasePaise: 2500,
      menu: menu.map((dish) => ({
        externalSku: dish.id,
        name: dish.name,
        description: "",
        category: "Mains",
        pricePaise: Math.round(dish.price * 100),
        isVeg: dish.veg_type === "veg",
        isVegan: false,
        isJainFriendly: dish.jain_friendly,
        isEggetarian: dish.veg_type === "egg",
        allergens: dish.allergens,
        spiceLevel: dish.spice_level <= 2 ? "mild" : dish.spice_level <= 3 ? "medium" : "hot",
        prepTimeMinutes: dish.prep_minutes,
        isAvailable: true,
        isPopular: false
      }))
    };
  })
};

fs.writeFileSync(path.join(dataDir, "dataset.json"), `${JSON.stringify(normalized, null, 2)}\n`);
console.log(`Normalized ${restaurants.length} restaurants and ${dishes.length} dishes.`);
