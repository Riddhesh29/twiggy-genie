import type { DietaryPreference } from "@/lib/config";
import { normalizeAllergenToken } from "@/lib/dataset/loader";

export interface ConstraintSubject {
  name: string;
  isVeg: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  isEggetarian: boolean;
  allergens: string[];
}

export interface UserConstraints {
  dietaryPreference: DietaryPreference;
  allergens: string[];
}

export interface ConstraintViolation {
  code: "DIETARY_VIOLATION" | "ALLERGEN_VIOLATION";
  message: string;
  allergen?: string;
  requiredDiet?: DietaryPreference;
}

export interface ConstraintCheckResult {
  allowed: boolean;
  violations: ConstraintViolation[];
}

/**
 * Authoritative code-level dietary and allergen guard.
 * Reads ONLY structured catalog flags/allergen arrays — never restaurant or item descriptions.
 */
export function checkItemConstraints(
  item: ConstraintSubject,
  user: UserConstraints
): ConstraintCheckResult {
  const violations: ConstraintViolation[] = [];
  const itemAllergens = new Set(item.allergens.map(normalizeAllergenToken));
  const blockedAllergens = user.allergens.map(normalizeAllergenToken);

  switch (user.dietaryPreference) {
    case "VEG":
      if (!item.isVeg) {
        violations.push({
          code: "DIETARY_VIOLATION",
          requiredDiet: "VEG",
          message: `"${item.name}" is non-vegetarian and violates your VEG preference.`
        });
      }
      break;
    case "NON_VEG":
      break;
    case "VEGAN":
      if (!item.isVegan) {
        violations.push({
          code: "DIETARY_VIOLATION",
          requiredDiet: "VEGAN",
          message: `"${item.name}" is not vegan and violates your VEGAN preference.`
        });
      }
      break;
    case "JAIN":
      if (!item.isJainFriendly || !item.isVeg) {
        violations.push({
          code: "DIETARY_VIOLATION",
          requiredDiet: "JAIN",
          message: `"${item.name}" is not marked Jain-friendly and violates your JAIN preference.`
        });
      }
      break;
    case "EGGETARIAN":
      if (!item.isVeg && !item.isEggetarian) {
        violations.push({
          code: "DIETARY_VIOLATION",
          requiredDiet: "EGGETARIAN",
          message: `"${item.name}" contains meat/seafood and violates your EGGETARIAN preference.`
        });
      }
      break;
    case "ANY":
    default:
      break;
  }

  for (const allergen of blockedAllergens) {
    if (itemAllergens.has(allergen)) {
      violations.push({
        code: "ALLERGEN_VIOLATION",
        allergen,
        message: `"${item.name}" contains declared allergen "${allergen}".`
      });
    }
  }

  return {
    allowed: violations.length === 0,
    violations
  };
}
