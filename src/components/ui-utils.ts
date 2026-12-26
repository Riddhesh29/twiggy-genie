export type DietaryPreference = "ANY" | "NON_VEG" | "VEG" | "VEGAN" | "JAIN" | "EGGETARIAN";

export interface UserProfile {
  id: string;
  externalId: string;
  name: string;
  email: string | null;
  authType?: "eval" | "customer";
  emailVerifiedAt?: string | null;
  dietaryPreference: DietaryPreference;
  allergens: string[];
  defaultAddress: string;
  defaultBudgetRupees: number;
  lat: number;
  lng: number;
}

export interface ToolTrace {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  errorCode?: string;
  resultPreview?: unknown;
}

export interface ClarificationOption {
  label: string;
  prompt: string;
  meta?: string;
}

export interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolTraces?: ToolTrace[];
  clarificationOptions?: ClarificationOption[];
  createdAt: string;
}

export interface PendingConfirmation {
  confirmationId: string;
  totalPaise: number;
  totalFormatted: string;
  restaurantName: string;
  expiresAt: string;
  requiresHighValueReconfirm: boolean;
  stage: "AWAITING_FIRST_YES" | "AWAITING_HIGH_VALUE_CONFIRM";
}

export interface OrderPreviewDTO {
  confirmationId: string;
  discountFormatted?: string;
  discountPaise?: number;
  promoCode?: string | null;
  paymentMethod?: string;
  scheduledFor?: string | null;
  expiresAt: string;
  ttlSeconds: number;
  deliveryAddress: string;
  restaurant: {
    id: string;
    slug: string;
    name: string;
    isOpen: boolean;
    opensAt: string;
    closesAt: string;
    neighborhood: string;
  };
  items: Array<{
    id: string;
    menuItemId: string;
    name: string;
    unitPriceFormatted: string;
    quantity: number;
    lineTotalFormatted: string;
    isVeg: boolean;
    allergens: string[];
  }>;
  subtotalFormatted: string;
  deliveryFeeFormatted: string;
  taxFormatted: string;
  totalPaise: number;
  totalFormatted: string;
  eta: {
    distanceKm: number;
    prepTimeMinutes: number;
    travelTimeMinutes: number;
    etaMinutes: number;
  };
  requiresHighValueReconfirm: boolean;
  highValueThresholdFormatted: string;
  nextStepMessage: string;
}

export interface RestaurantItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  descriptionFlaggedInjection?: boolean;
  cuisines: string[];
  isVegOnly: boolean;
  rating: number;
  ratingCount: number;
  priceLevel: number;
  avgPriceForTwoPaise: number;
  avgPriceForTwoFormatted: string;
  isOpen: boolean;
  opensAt: string;
  closesAt: string;
  neighborhood: string;
  city: string;
  distanceKm: number;
  prepTimeMinutes: number;
  travelTimeMinutes: number;
  etaMinutes: number;
  deliveryFeePaise: number;
  deliveryFeeFormatted: string;
  menuItemCount?: number;
  compatibleMenuItemCount?: number;
}

export interface MenuItemDTO {
  id: string;
  name: string;
  description: string;
  descriptionFlaggedInjection?: boolean;
  category: string;
  pricePaise: number;
  priceFormatted: string;
  isVeg: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  isEggetarian: boolean;
  allergens: string[];
  spiceLevel: string;
  prepTimeMinutes: number;
  isAvailable: boolean;
  isPopular: boolean;
  constraintCheck: {
    allowed: boolean;
    violations: Array<{ code: string; message: string }>;
  };
}

export interface CartDTO {
  isEmpty: boolean;
  restaurant: {
    id: string;
    slug: string;
    name: string;
    isOpen: boolean;
    opensAt: string;
    closesAt: string;
    neighborhood: string;
  } | null;
  items: Array<{
    id: string;
    menuItemId: string;
    notes?: string | null;
    name: string;
    category: string;
    unitPricePaise: number;
    unitPriceFormatted: string;
    quantity: number;
    lineTotalPaise: number;
    lineTotalFormatted: string;
    isVeg: boolean;
    allergens: string[];
  }>;
  itemCount: number;
  subtotalFormatted: string;
  deliveryFeeFormatted: string;
  taxFormatted: string;
  totalPaise: number;
  totalFormatted: string;
  requiresHighValueReconfirm: boolean;
  highValueThresholdFormatted: string;
  eta: {
    distanceKm: number;
    prepTimeMinutes: number;
    travelTimeMinutes: number;
    etaMinutes: number;
  } | null;
  constraintWarnings: string[];
  deliveryAddress: string;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  confirmationId: string;
  status: string;
  statusDescription: string;
  progressPct: number;
  canCancel: boolean;
  deliveryAddress: string;
  restaurant: { id: string; name: string; slug: string; neighborhood: string };
  subtotalFormatted: string;
  deliveryFeeFormatted: string;
  taxFormatted: string;
  totalFormatted: string;
  prepTimeMinutes: number;
  travelTimeMinutes: number;
  etaMinutes: number;
  etaRemainingMinutes: number;
  distanceKm: number;
  highValueConfirmed: boolean;
  autoSimEnabled: boolean;
  placedAt: string;
  restaurantRating?: number | null;
  restaurantReview?: string | null;
  scheduledFor?: string | null;
  paymentMethod?: string;
  discountFormatted?: string;
  promoCode?: string | null;
  deliveryRating?: number | null;
  deliveryRatingComment?: string | null;
  deliveryRatedAt?: string | null;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    lineTotalFormatted: string;
    isVeg: boolean;
  }>;
  events: Array<{
    id: string;
    status: string;
    message: string;
    actor: string;
    createdAt: string;
  }>;
}

export const COMMON_ALLERGENS = [
  "peanut",
  "tree_nut",
  "dairy",
  "gluten",
  "soy",
  "egg",
  "shellfish",
  "sesame"
] as const;

export function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
}

export function formatDietLabel(diet?: DietaryPreference): string {
  switch (diet) {
    case "VEG":
      return "Veg";
    case "VEGAN":
      return "Vegan";
    case "JAIN":
      return "Jain";
    case "EGGETARIAN":
      return "Eggetarian";
    default:
      return "Any";
  }
}

export function formatShortName(name?: string, fallback?: string): string {
  const source = (name || fallback || "Guest").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "Guest";
  const second = parts[1].replace(/[()]/g, "");
  return second ? `${parts[0]} ${second[0]}.` : parts[0];
}

export function formatStatusLabel(status: string): string {
  switch (status) {
    case "PLACED":
      return "Placed";
    case "ACCEPTED":
      return "Confirmed";
    case "PREPARING":
      return "Preparing";
    case "OUT_FOR_DELIVERY":
      return "On the way";
    case "DELIVERED":
      return "Delivered";
    case "CANCELLED":
      return "Cancelled";
    default:
      return status;
  }
}
