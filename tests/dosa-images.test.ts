import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import catalog from "../data/assignment-v1/dataset.json";
import { menuDishImage, dishPhotoCredit } from "../src/components/food-images";

test("every catalog dosa variant has its own local illustration", () => {
  const names = [...new Set(catalog.restaurants.flatMap((r) =>
    r.menu.map((item) => item.name).filter((name) => name.toLowerCase().includes("dosa"))
  ))];
  const images = names.map((name) => {
    const image = menuDishImage({ id: name, name });
    const file = path.join(process.cwd(), "public", image);
    assert.ok(existsSync(file), name);
    assert.ok(readFileSync(file, "utf8").includes("<svg"), name);
    assert.equal(dishPhotoCredit(name), undefined);
    return image;
  });
  assert.ok(names.length >= 30);
  assert.equal(new Set(images).size, names.length);
});
