import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * Canonical normalized dataset schema for Twiggy Genie.
 *
 * When a real assignment dataset is supplied via DATASET_PATH, either format it
 * to this schema directly or add a thin adapter in `normalizeRawDataset()` below.
 * No assumptions are made about the contents of any external/real dataset.
 */
export const datasetMenuItemSchema = z.object({
  externalSku: z.string().optional(),
  name: z.string().min(1),
  description: z.string().default(""),
  category: z.string().default("Mains"),
  pricePaise: z.number().int().nonnegative(),
  isVeg: z.boolean().default(false),
  isVegan: z.boolean().default(false),
  isJainFriendly: z.boolean().default(false),
  isEggetarian: z.boolean().default(false),
  allergens: z.array(z.string()).default([]),
  spiceLevel: z.enum(["mild", "medium", "hot"]).default("medium"),
  prepTimeMinutes: z.number().int().positive().default(15),
  isAvailable: z.boolean().default(true),
  isPopular: z.boolean().default(false)
});

export const datasetRestaurantSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  cuisines: z.array(z.string()).min(1),
  isVegOnly: z.boolean().default(false),
  rating: z.number().min(0).max(5).default(4.0),
  ratingCount: z.number().int().nonnegative().default(0),
  priceLevel: z.number().int().min(1).max(4).default(2),
  avgPriceForTwoPaise: z.number().int().nonnegative().default(60000),
  prepTimeMinutes: z.number().int().positive().default(20),
  isOpen: z.boolean().default(true),
  opensAt: z.string().default("09:00"),
  closesAt: z.string().default("23:00"),
  lat: z.number(),
  lng: z.number(),
  neighborhood: z.string().default(""),
  city: z.string().default("Bengaluru"),
  imageUrl: z.string().url().optional(),
  deliveryFeeBasePaise: z.number().int().nonnegative().default(2500),
  menu: z.array(datasetMenuItemSchema).default([])
});

export const datasetFileSchema = z.object({
  metadata: z
    .object({
      source: z.string().default("CUSTOM_DATASET"),
      version: z.string().default("1.0.0"),
      notice: z.string().optional()
    })
    .optional(),
  restaurants: z.array(datasetRestaurantSchema).min(1)
});

export type DatasetFile = z.infer<typeof datasetFileSchema>;
export type DatasetRestaurant = z.infer<typeof datasetRestaurantSchema>;
export type DatasetMenuItem = z.infer<typeof datasetMenuItemSchema>;

export function normalizeAllergenToken(token: string): string {
  return token
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/^peanuts$/, "peanut")
    .replace(/^tree_nuts$/, "tree_nut")
    .replace(/^nuts$/, "tree_nut")
    .replace(/^eggs$/, "egg")
    .replace(/^milk$/, "dairy")
    .replace(/^lactose$/, "dairy")
    .replace(/^wheat$/, "gluten")
    .replace(/^soya$/, "soy")
    .replace(/^crustaceans$/, "shellfish");
}

export function loadDatasetFromDisk(datasetPath?: string): {
  resolvedPath: string;
  data: DatasetFile;
} {
  const configured = datasetPath ?? process.env.DATASET_PATH ?? "./data/assignment-v1/dataset.json";
  const resolvedPath = path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);

  if (!fs.existsSync(resolvedPath)) {
    throw new Error(
      `Dataset file not found at "${resolvedPath}". Set DATASET_PATH or restore ./data/assignment-v1/dataset.json.`
    );
  }

  const rawText = fs.readFileSync(resolvedPath, "utf8");
  const parsedJson = JSON.parse(rawText);
  const validated = datasetFileSchema.parse(parsedJson);

  return {
    resolvedPath,
    data: {
      ...validated,
      restaurants: validated.restaurants.map((restaurant) => ({
        ...restaurant,
        menu: restaurant.menu.map((item) => ({
          ...item,
          allergens: Array.from(new Set(item.allergens.map(normalizeAllergenToken)))
        }))
      }))
    }
  };
}
