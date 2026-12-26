import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync } from "node:fs";
import path from "node:path";
import catalog from "../data/assignment-v1/dataset.json";
import sample from "../data/sample-dataset.json";
import coverDishes from "../src/components/restaurant-cover-dishes.json";
import { menuDishImage, restaurantCoverImage } from "../src/components/food-images";

const restaurants = [...catalog.restaurants, ...sample.restaurants];
const baseKey = (name: string) => name.toLowerCase().replace(/\s*\([^)]*\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

test("every listed dish has a local, dish-specific image", () => {
  const images = new Map<string, string>();
  for (const restaurant of restaurants) {
    for (const item of restaurant.menu) {
      const image = menuDishImage({ id: item.name, name: item.name });
      assert.notEqual(image, "/food-illustrations/menu-item.svg", item.name);
      assert.ok(existsSync(path.join(process.cwd(), "public", image)), item.name);
      const existing = images.get(image);
      if (existing) assert.equal(existing, baseKey(item.name), "Unrelated dishes share " + image);
      images.set(image, baseKey(item.name));
    }
  }
  assert.ok(images.size >= 140);
});

test("each restaurant cover features a dish from its own menu", () => {
  for (const restaurant of restaurants) {
    const dish = (coverDishes as Record<string, string>)[restaurant.slug];
    assert.ok(restaurant.menu.some((item) => item.name === dish), restaurant.name);
    const image = restaurantCoverImage(restaurant);
    assert.ok(existsSync(path.join(process.cwd(), "public", image)), restaurant.name);
  }
});
