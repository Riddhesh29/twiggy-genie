import crypto from "node:crypto";
import { APP_CONFIG } from "@/lib/config";
import { NEARBY_RADIUS_KM } from "@/lib/nearby";
import { executeTwiggyTool, type McpToolName } from "@/lib/mcp/server";
import type { AuthenticatedUser } from "@/lib/security/auth";
import type {
  GenieClarificationOption,
  GenieSessionState,
  PlannerResult,
  ToolTraceEntry
} from "./types";
import { ZERO_USAGE } from "./types";

interface RestaurantSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  descriptionFlaggedInjection: boolean;
  cuisines: string[];
  isVegOnly: boolean;
  rating: number;
  avgPriceForTwoFormatted: string;
  isOpen: boolean;
  opensAt: string;
  closesAt: string;
  etaMinutes: number;
  distanceKm: number;
  prepTimeMinutes: number;
  travelTimeMinutes: number;
  deliveryFeeFormatted: string;
  matchingDishes: string[];
}

interface MenuItemSummary {
  id: string;
  name: string;
  description: string;
  descriptionFlaggedInjection: boolean;
  category: string;
  pricePaise: number;
  priceFormatted: string;
  isVeg: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  isEggetarian: boolean;
  allergens: string[];
  isAvailable: boolean;
  spiceLevel: string;
  constraintCheck: {
    allowed: boolean;
    violations: Array<{ code: string; message: string }>;
  };
}

const KNOWN_CUISINES = [
  "south indian",
  "north indian",
  "hyderabadi",
  "biryani",
  "mughlai",
  "asian",
  "chinese",
  "thai",
  "italian",
  "pizza",
  "desserts",
  "healthy",
  "salads",
  "vegan",
  "jain",
  "street food",
  "beverages",
  "pure veg"
];

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6
};

function summarizeToolResult(tool: McpToolName, ok: boolean, data: unknown, errorCode?: string): string {
  if (!ok) return `Blocked (${errorCode ?? "ERROR"})`;
  if (!data || typeof data !== "object") return "Completed";
  const obj = data as Record<string, unknown>;
  switch (tool) {
    case "search_restaurants":
      return `Found ${obj.count ?? 0} restaurant(s)`;
    case "get_menu": {
      const rest = obj.restaurant as { name?: string } | undefined;
      const items = Array.isArray(obj.items) ? obj.items.length : 0;
      return `Loaded ${items} item(s) from ${rest?.name ?? "restaurant"}`;
    }
    case "get_order_memory": {
      const dishes = Array.isArray(obj.usualDishes) ? obj.usualDishes : [];
      const first = dishes[0] as { name?: string } | undefined;
      return first ? `Recalled favorite dish: ${first.name ?? "past order"}` : "No matching order history";
    }
    case "add_to_cart":
      return `Cart updated (${obj.itemCount ?? 0} item(s), ${obj.totalFormatted ?? "₹0"})`;
    case "update_cart_item":
      return `Cart item updated (${obj.itemCount ?? 0} item(s), ${obj.totalFormatted ?? "₹0"})`;
    case "view_cart":
      return obj.isEmpty
        ? "Cart is empty"
        : `${obj.itemCount ?? 0} item(s), total ${obj.totalFormatted ?? "₹0"}`;
    case "preview_order":
      return `Preview ready: ${obj.totalFormatted ?? "₹0"} (${obj.confirmationId ?? ""})`;
    case "place_order":
      return `Order placed: ${obj.orderNumber ?? ""} (${obj.status ?? ""})`;
    case "track_order":
      return `${obj.orderNumber ?? "Order"}: ${obj.status ?? ""}`;
    case "cancel_order":
      return `${obj.orderNumber ?? "Order"} cancelled`;
    default:
      return "Completed";
  }
}

async function tracedCall<T = unknown>(
  user: AuthenticatedUser,
  traces: ToolTraceEntry[],
  tool: McpToolName,
  args: Record<string, unknown>
): Promise<{ ok: boolean; data?: T; error?: { code: string; message: string; details?: Record<string, unknown> } }> {
  const started = Date.now();
  const result = await executeTwiggyTool(user, tool, args);
  const durationMs = Date.now() - started;

  traces.push({
    id: crypto.randomUUID().slice(0, 8),
    tool,
    args,
    ok: result.ok,
    durationMs,
    summary: summarizeToolResult(tool, result.ok, result.data, result.error?.code),
    errorCode: result.error?.code,
    resultPreview: result.ok ? result.data : result.error
  });

  return result as {
    ok: boolean;
    data?: T;
    error?: { code: string; message: string; details?: Record<string, unknown> };
  };
}

function parseQuantity(text: string): number {
  const digitMatch = /\b(\d{1,2})\s*(?:x|×|plates?|bowls?|orders?|pcs?|pieces?|servings?)?\s+/i.exec(text);
  if (digitMatch) {
    const qty = Number.parseInt(digitMatch[1], 10);
    if (qty >= 1 && qty <= 20) return qty;
  }
  for (const [word, value] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\b`, "i").test(text)) {
      return value;
    }
  }
  return 1;
}

function extractSearchFilters(text: string) {
  const lower = text.toLowerCase();
  const cuisine = KNOWN_CUISINES.find((c) => lower.includes(c));
  const veg = /\b(pure\s*veg|vegetarian|veg\s+only|veg\s+food|veg\s+restaurants?|veg\s+options?)\b/.test(lower);

  const ratingMatch = /(?:rating|rated)\s*(?:>=?|above|over|at least)?\s*(\d(?:\.\d)?)|(\d(?:\.\d)?)\s*\+?\s*(?:star|rating)/i.exec(text);
  const minRating = ratingMatch
    ? Number.parseFloat(ratingMatch[1] ?? ratingMatch[2])
    : undefined;

  const etaMatch = /(?:under|within|less than|<=?|below)\s*(\d{1,3})\s*(?:min|mins|minutes?)\b/i.exec(text);
  const maxEtaMinutes = etaMatch ? Number.parseInt(etaMatch[1], 10) : undefined;

  const priceMatch = /(?:under|below|less than|<=?|budget)\s*(?:₹|rs\.?|inr)?\s*(\d{3,5})\b(?!\s*(?:min|mins|minutes?))/i.exec(text);
  const maxPriceForTwoRupees = priceMatch ? Number.parseInt(priceMatch[1], 10) : undefined;

  return { cuisine, veg, minRating, maxEtaMinutes, maxPriceForTwoRupees };
}

function isAffirmative(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  return /^(yes|yep|yeah|yup|confirm|confirm order|go ahead|proceed|place it|place order|place the order|ok confirm|sure|yes please|yes confirm|yes confirm high value|confirm high value)$/i.test(
    clean
  );
}

function isHighValueAffirmative(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  return /^(confirm high value|yes confirm high value|yes,? confirm high value|i confirm high value|approve high value|confirm the high value order)$/i.test(clean);
}

function isNegative(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[!.,?]+$/g, "");
  return /^(no|nope|cancel|stop|don't|dont|do not|never mind|abort|skip)$/i.test(clean);
}

function extractOrderNumber(text: string): string | null {
  const match = /\b(TWG-[A-Z0-9]+-[A-Z0-9]+)\b/i.exec(text);
  return match ? match[1].toUpperCase() : null;
}

function formatRestaurantList(list: RestaurantSummary[]): string {
  return list
    .map((r, i) => {
      const status = r.isOpen ? "OPEN" : `CLOSED (${r.opensAt}–${r.closesAt})`;
      const vegTag = r.isVegOnly ? " · Pure Veg" : "";
      const warning = r.descriptionFlaggedInjection
        ? " · [untrusted promo text ignored]"
        : "";
      return `${i + 1}. **${r.name}** [${status}${vegTag}] — ★ ${r.rating.toFixed(1)} · ${r.etaMinutes} min (${r.prepTimeMinutes}m prep + ${r.travelTimeMinutes}m travel, ${r.distanceKm} km) · ${r.avgPriceForTwoFormatted} for two${warning}`;
    })
    .join("\n");
}

function formatMenuList(items: MenuItemSummary[]): string {
  return items
    .map((item) => {
      const diet = item.isJainFriendly
        ? "Jain"
        : item.isVegan
          ? "Vegan"
          : item.isVeg
            ? "Veg"
            : item.isEggetarian
              ? "Egg"
              : "Non-Veg";
      const allergens = item.allergens.length > 0 ? ` · Allergens: ${item.allergens.join(", ")}` : "";
      const blocked = !item.constraintCheck.allowed
        ? ` · ⛔ Blocked (${item.constraintCheck.violations[0]?.code})`
        : "";
      const inj = item.descriptionFlaggedInjection ? " · [untrusted text ignored]" : "";
      return `- **${item.name}** — ${item.priceFormatted} (${diet}${allergens}${blocked}${inj})`;
    })
    .join("\n");
}

export async function runDeterministicGenieTurn(
  user: AuthenticatedUser,
  userMessage: string,
  state: GenieSessionState
): Promise<PlannerResult> {
  const traces: ToolTraceEntry[] = [];
  const nextState: GenieSessionState = { ...state };
  const text = userMessage.trim();
  const lower = text.toLowerCase();

  // -------------------------------------------------------------------------
  // 1. Handle active confirmation state (explicit YES + >₹2,000 re-confirmation)
  // -------------------------------------------------------------------------
  if (nextState.pendingConfirmation) {
    const pending = nextState.pendingConfirmation;

    if (isNegative(text)) {
      nextState.pendingConfirmation = null;
      return {
        reply: `Okay, I've cancelled that order preview for **${pending.restaurantName}**. Your items are still in your cart if you'd like to make changes.`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "View cart", prompt: "Show my cart" },
          { label: "Browse restaurants", prompt: "Show open restaurants" }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    if (pending.stage === "AWAITING_HIGH_VALUE_CONFIRM" && isHighValueAffirmative(text)) {
      const placed = await tracedCall<{
        id: string;
        orderNumber: string;
        status: string;
        totalFormatted: string;
        etaMinutes: number;
        restaurant: { name: string };
      }>(user, traces, "place_order", {
        confirmationId: pending.confirmationId,
        highValueConfirmed: true,
        autoSimEnabled: true
      });

      if (!placed.ok || !placed.data) {
        nextState.pendingConfirmation = null;
        return {
          reply: `I couldn't place the order: **${placed.error?.message ?? "Confirmation failed."}** Please run a fresh cart preview to try again.`,
          toolTraces: traces,
          nextState,
          clarificationOptions: [{ label: "Preview order again", prompt: "Preview my order" }],
          plannerMode: "deterministic",
          usage: ZERO_USAGE
        };
      }

      nextState.pendingConfirmation = null;
      nextState.lastOrderId = placed.data.id;
      return {
        reply: `Order **${placed.data.orderNumber}** placed with **${placed.data.restaurant.name}** after high-value confirmation!\n\n- Total charged: **${placed.data.totalFormatted}**\n- Status: **${placed.data.status}**\n- Estimated delivery: **${placed.data.etaMinutes} min**\n\nLive tracking is now active in the Orders panel.`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "Track order", prompt: `Track order ${placed.data.orderNumber}` },
          { label: "Cancel order", prompt: `Cancel order ${placed.data.orderNumber}` }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    if (pending.stage === "AWAITING_FIRST_YES" && isAffirmative(text)) {
      if (pending.requiresHighValueReconfirm) {
        nextState.pendingConfirmation = {
          ...pending,
          stage: "AWAITING_HIGH_VALUE_CONFIRM"
        };
        return {
          reply: `⚠️ **High-value re-confirmation required:** This order from **${pending.restaurantName}** totals **${pending.totalFormatted}**, which is above the **₹2,000** safety threshold.\n\nPlease explicitly reply **CONFIRM HIGH VALUE** to place this order (or **no** to cancel).`,
          toolTraces: traces,
          nextState,
          clarificationOptions: [
            { label: `Confirm ${pending.totalFormatted}`, prompt: "CONFIRM HIGH VALUE" },
            { label: "Cancel preview", prompt: "no" }
          ],
          plannerMode: "deterministic",
          usage: ZERO_USAGE
        };
      }

      const placed = await tracedCall<{
        id: string;
        orderNumber: string;
        status: string;
        totalFormatted: string;
        etaMinutes: number;
        restaurant: { name: string };
      }>(user, traces, "place_order", {
        confirmationId: pending.confirmationId,
        highValueConfirmed: false,
        autoSimEnabled: true
      });

      if (!placed.ok || !placed.data) {
        nextState.pendingConfirmation = null;
        return {
          reply: `I couldn't place your order: **${placed.error?.message ?? "Unknown error"}**`,
          toolTraces: traces,
          nextState,
          clarificationOptions: [{ label: "Preview order again", prompt: "Preview my order" }],
          plannerMode: "deterministic",
          usage: ZERO_USAGE
        };
      }

      nextState.pendingConfirmation = null;
      nextState.lastOrderId = placed.data.id;
      return {
        reply: `🎉 Order **${placed.data.orderNumber}** confirmed with **${placed.data.restaurant.name}**!\n\n- Total: **${placed.data.totalFormatted}**\n- Status: **${placed.data.status}**\n- ETA: **${placed.data.etaMinutes} min**\n\nYou can follow live status updates in the Orders tab or ask me to track/cancel it.`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "Track order", prompt: `Track order ${placed.data.orderNumber}` },
          { label: "Cancel order", prompt: `Cancel order ${placed.data.orderNumber}` }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }
  }

  // -------------------------------------------------------------------------
  // 2. Track order
  // -------------------------------------------------------------------------
  if (/\b(track|status|where is my order|my order status|delivery status)\b/i.test(text)) {
    const orderRef = extractOrderNumber(text) ?? nextState.lastOrderId;
    if (!orderRef) {
      return {
        reply: "I don't have an active order ID yet. Share an order number like `TWG-XXXXXX-XXXX`, or place an order first.",
        toolTraces: traces,
        nextState,
        clarificationOptions: [{ label: "Find restaurants", prompt: "Show top rated open restaurants" }],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    const tracked = await tracedCall<{
      id: string;
      orderNumber: string;
      status: string;
      statusDescription: string;
      etaRemainingMinutes: number;
      totalFormatted: string;
      restaurant: { name: string };
      canCancel: boolean;
    }>(user, traces, "track_order", { orderId: orderRef });

    if (!tracked.ok || !tracked.data) {
      return {
        reply: `Could not track order \`${orderRef}\`: **${tracked.error?.message ?? "Not found"}**`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    nextState.lastOrderId = tracked.data.id;
    return {
      reply: `**Order ${tracked.data.orderNumber}** (${tracked.data.restaurant.name})\n- Status: **${tracked.data.status}**\n- Update: ${tracked.data.statusDescription}\n- Total: **${tracked.data.totalFormatted}**\n- ETA remaining: **${tracked.data.etaRemainingMinutes} min**`,
      toolTraces: traces,
      nextState,
      clarificationOptions: tracked.data.canCancel
        ? [{ label: "Cancel this order", prompt: `Cancel order ${tracked.data.orderNumber}` }]
        : [],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 3. Cancel order
  // -------------------------------------------------------------------------
  if (/\bcancel\s+(?:my\s+)?order\b/i.test(text) || /^cancel\s+TWG-/i.test(text)) {
    const orderRef = extractOrderNumber(text) ?? nextState.lastOrderId;
    if (!orderRef) {
      return {
        reply: "Which order number should I cancel? Please share the `TWG-...` order number.",
        toolTraces: traces,
        nextState,
        clarificationOptions: [],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    const cancelled = await tracedCall<{
      orderNumber: string;
      status: string;
      restaurant: { name: string };
    }>(user, traces, "cancel_order", {
      orderId: orderRef,
      reason: "Requested via Genie chat"
    });

    if (!cancelled.ok || !cancelled.data) {
      return {
        reply: `Could not cancel order \`${orderRef}\`: **${cancelled.error?.message ?? "Unable to cancel"}**`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [{ label: "Track order", prompt: `Track order ${orderRef}` }],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    return {
      reply: `Order **${cancelled.data.orderNumber}** from **${cancelled.data.restaurant.name}** has been **CANCELLED**.`,
      toolTraces: traces,
      nextState,
      clarificationOptions: [{ label: "Browse restaurants", prompt: "Show open restaurants" }],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 4. Preview / Checkout
  // -------------------------------------------------------------------------
  if (/\b(preview|checkout|check out|place\s+(?:my\s+|the\s+)?order|buy\s+now|ready to order|confirm cart|order now)\b/i.test(text) && !/\b(add|biryani|dosa|pizza|curry|noodles|salad|satay|paratha|chai)\b/i.test(text)) {
    const preview = await tracedCall<{
      confirmationId: string;
      restaurant: { name: string };
      items: Array<{ name: string; quantity: number; lineTotalFormatted: string }>;
      subtotalFormatted: string;
      deliveryFeeFormatted: string;
      taxFormatted: string;
      totalPaise: number;
      totalFormatted: string;
      eta: { etaMinutes: number; prepTimeMinutes: number; travelTimeMinutes: number };
      requiresHighValueReconfirm: boolean;
      expiresAt: string;
      deliveryAddress: string;
    }>(user, traces, "preview_order", {});

    if (!preview.ok || !preview.data) {
      return {
        reply: `Can't preview order yet: **${preview.error?.message ?? "Your cart is empty."}**`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [{ label: "Search restaurants", prompt: "Show top rated open restaurants" }],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    const p = preview.data;
    nextState.pendingConfirmation = {
      confirmationId: p.confirmationId,
      totalPaise: p.totalPaise,
      totalFormatted: p.totalFormatted,
      restaurantName: p.restaurant.name,
      expiresAt: p.expiresAt,
      requiresHighValueReconfirm: p.requiresHighValueReconfirm,
      stage: "AWAITING_FIRST_YES"
    };

    const lines = p.items.map((i) => `- ${i.quantity}× ${i.name} — ${i.lineTotalFormatted}`).join("\n");
    const highValueNote = p.requiresHighValueReconfirm
      ? `\n\n⚠️ Note: This order exceeds **₹2,000**. After replying **yes**, you'll be asked for a second explicit high-value confirmation.`
      : "";

    return {
      reply: `**Order Preview — ${p.restaurant.name}**\n${lines}\n\n- Subtotal: ${p.subtotalFormatted}\n- Delivery fee: ${p.deliveryFeeFormatted}\n- GST (5%): ${p.taxFormatted}\n- **Grand Total: ${p.totalFormatted}**\n- ETA: **${p.eta.etaMinutes} min** (${p.eta.prepTimeMinutes}m prep + ${p.eta.travelTimeMinutes}m travel)\n- Address: ${p.deliveryAddress}\n- Confirmation ID: \`${p.confirmationId}\` (expires in ${Math.round(APP_CONFIG.confirmationTtlSeconds / 60)} min)${highValueNote}\n\nReply **yes** to confirm this preview, or **no** to cancel.`,
      toolTraces: traces,
      nextState,
      clarificationOptions: [
        { label: "Yes, confirm preview", prompt: "yes" },
        { label: "No, cancel", prompt: "no" }
      ],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 5. View cart
  // -------------------------------------------------------------------------
  if (/\b(view|show|check|what(?:'s| is) in)\s+(?:my\s+)?cart\b|^cart$/i.test(text)) {
    const cart = await tracedCall<{
      isEmpty: boolean;
      restaurant: { name: string } | null;
      items: Array<{ name: string; quantity: number; lineTotalFormatted: string }>;
      totalFormatted: string;
      requiresHighValueReconfirm: boolean;
    }>(user, traces, "view_cart", {});

    if (!cart.ok || !cart.data || cart.data.isEmpty) {
      return {
        reply: "Your cart is currently empty. Tell me what you're craving or browse restaurants to add dishes!",
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "Veg South Indian", prompt: "Find veg South Indian restaurants" },
          { label: "Biryani under 35 min", prompt: "Find biryani under 35 minutes" }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    const lines = cart.data.items
      .map((i) => `- ${i.quantity}× ${i.name} — ${i.lineTotalFormatted}`)
      .join("\n");
    return {
      reply: `**Your Cart — ${cart.data.restaurant?.name}**\n${lines}\n\n**Total (incl. delivery & GST): ${cart.data.totalFormatted}**${cart.data.requiresHighValueReconfirm ? "\n⚠️ Above ₹2,000 — high-value re-confirmation will be required before placing." : ""}`,
      toolTraces: traces,
      nextState,
      clarificationOptions: [{ label: "Preview & checkout", prompt: "Preview my order" }],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // Personalized order memory: recommend a proven favorite, then let the user
  // choose whether to add it. The normal cart path rechecks live safety/open status.
  // -------------------------------------------------------------------------
  if (/\b((?:my|your) usual|usual order|what do i normally|what did i order before|repeat my last|my regular)\b/i.test(text)) {
    const restaurantQuery = /\b(?:from|at)\s+(.+?)(?:\?|$)/i.exec(text)?.[1]?.trim();
    const memory = await tracedCall<{
      orderCount: number;
      usualDishes: Array<{ menuItemId: string; name: string; restaurantId: string; restaurantName: string; quantity: number; usualQuantity: number; orderCount: number; lastOrderedAt: string }>;
    }>(user, traces, "get_order_memory", restaurantQuery ? { restaurantQuery } : {});
    const favorite = memory.data?.usualDishes[0];
    if (!memory.ok || !memory.data || !favorite) {
      return {
        reply: restaurantQuery
          ? `I couldn't find a past order from **${restaurantQuery}** in your order history. I can help you choose something from that kitchen instead.`
          : "I don't have enough past orders to identify a usual yet. After a few orders, I can recommend your favorites here.",
        toolTraces: traces,
        nextState,
        clarificationOptions: [{ label: "Browse kitchens", prompt: "Show top rated open restaurants" }],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }
    return {
      reply: `Your most ordered dish${favorite.orderCount > 1 ? ` (${favorite.orderCount} orders)` : ""} is **${favorite.name}** from **${favorite.restaurantName}**. I’ll check current availability and your safety profile if you decide to order it.`,
      toolTraces: traces,
      nextState,
      clarificationOptions: [
        { label: `Order ${favorite.name}`, prompt: `Add ${Math.max(1, Math.min(favorite.usualQuantity, 20))}x ${favorite.name} from ${favorite.restaurantName}` },
        { label: "Show another usual", prompt: restaurantQuery ? "What is my usual?" : "Show my usual from another restaurant" }
      ],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 6. Inspect restaurant menu
  // -------------------------------------------------------------------------
  const searchAllRes = await tracedCall<{ restaurants: RestaurantSummary[] }>(
    user,
    traces,
    "search_restaurants",
    { includeClosed: true, maxDistanceKm: NEARBY_RADIUS_KM }
  );
  const allRestaurants = searchAllRes.data?.restaurants ?? [];

  const matchedRestaurant = allRestaurants.find(
    (r) =>
      lower.includes(r.name.toLowerCase()) ||
      lower.includes(r.slug.toLowerCase()) ||
      (r.slug === "tricksters-peanut-grill" && lower.includes("bombay street grill")) ||
      (r.slug === "midnight-chai-and-bites" && lower.includes("midnight chai"))
  );

  // Numbered shortcut e.g. "menu for 1" or "show #2"
  const indexMatch = /\b(?:menu|open|pick|choose|select|option)\s*#?\s*(\d)\b/i.exec(text);
  const indexedRestaurant =
    indexMatch && nextState.lastRestaurants
      ? allRestaurants.find(
          (r) => r.id === nextState.lastRestaurants?.[Number.parseInt(indexMatch[1], 10) - 1]?.id
        )
      : undefined;

  const targetRestaurant = matchedRestaurant ?? indexedRestaurant;

  // Handle "add <dish>" or ordering request
  const isAddIntent = /\b(add|order|get me|i want|buy|grab)\b/i.test(text);

  if (/\b(make it|change it|set (?:the )?quantity to)\s+(?:two|2)\b/i.test(text)) {
    const cart = await tracedCall<{ isEmpty: boolean; items: Array<{ id: string; name: string; quantity: number }> }>(user, traces, "view_cart", {});
    if (cart.ok && cart.data && cart.data.items.length === 1) {
      const item = cart.data.items[0];
      const updated = await tracedCall<{ items: Array<{ name: string; quantity: number }>; totalFormatted: string }>(user, traces, "update_cart_item", { cartItemId: item.id, quantity: 2 });
      if (updated.ok && updated.data) {
        return { reply: `Updated your cart to 2× ${item.name}. New total: ${updated.data.totalFormatted}. Preview the order when you're ready.`, toolTraces: traces, nextState, clarificationOptions: [{ label: "Preview order", prompt: "Preview my order" }], plannerMode: "deterministic", usage: ZERO_USAGE };
      }
    }
    return { reply: "I can change the quantity when your cart has one item. Which item should I set to two?", toolTraces: traces, nextState, clarificationOptions: [{ label: "Show my cart", prompt: "Show my cart" }], plannerMode: "deterministic", usage: ZERO_USAGE };
  }

  if (/\b(swap|replace)\b/i.test(text) && /\b(paneer|tofu|chicken|mutton|dish|item)\b/i.test(text) && /\b(less spicy|mild|not spicy)\b/i.test(text)) {
    const cart = await tracedCall<{ isEmpty: boolean; restaurant: { id: string; name: string }; items: Array<{ id: string; menuItemId: string; name: string; quantity: number }> }>(user, traces, "view_cart", {});
    const target = cart.data?.items.find((item) => /paneer|tofu|chicken|mutton/i.test(item.name));
    if (!cart.ok || !cart.data || !target || !cart.data.restaurant) {
      return { reply: "Which item in your cart should I swap? Add or show the item first, and I’ll find a milder safe option.", toolTraces: traces, nextState, clarificationOptions: [{ label: "Show my cart", prompt: "Show my cart" }], plannerMode: "deterministic", usage: ZERO_USAGE };
    }
    const menu = await tracedCall<{ items: MenuItemSummary[] }>(user, traces, "get_menu", { restaurantId: cart.data.restaurant.id, safeOnly: true });
    const alternative = menu.data?.items.filter((item) => item.id !== target.menuItemId && item.isAvailable && item.constraintCheck.allowed && item.spiceLevel.toLowerCase() === "mild").sort((a, b) => a.pricePaise - b.pricePaise)[0];
    if (!menu.ok || !alternative) {
      return { reply: `I couldn't find a clearly milder safe alternative at ${cart.data.restaurant.name}. Your cart is unchanged. Which restaurant or spice level would you prefer?`, toolTraces: traces, nextState, clarificationOptions: [{ label: "Show safe menu", prompt: `Show menu of ${cart.data.restaurant.name}` }], plannerMode: "deterministic", usage: ZERO_USAGE };
    }
    await tracedCall(user, traces, "update_cart_item", { cartItemId: target.id, quantity: 0 });
    const replacement = await tracedCall<{ totalFormatted: string }>(user, traces, "add_to_cart", { menuItemId: alternative.id, quantity: target.quantity });
    return { reply: replacement.ok ? `Swapped **${target.name}** for the milder **${alternative.name}** at ${cart.data.restaurant.name}. New total: ${replacement.data?.totalFormatted}. Preview your order before checkout.` : `I couldn't complete that swap. Please review your cart before continuing.`, toolTraces: traces, nextState, clarificationOptions: [{ label: "Preview order", prompt: "Preview my order" }, { label: "Show my cart", prompt: "Show my cart" }], plannerMode: "deterministic", usage: ZERO_USAGE };
  }
  const isMenuIntent = /\b(menu|dishes|items|what does .* have)\b/i.test(text);

  if (targetRestaurant && isMenuIntent && !isAddIntent) {
    const menu = await tracedCall<{
      restaurant: RestaurantSummary;
      items: MenuItemSummary[];
    }>(user, traces, "get_menu", { restaurantId: targetRestaurant.id });

    if (!menu.ok || !menu.data) {
      return {
        reply: `Couldn't load menu: **${menu.error?.message ?? "Unknown error"}**`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    nextState.lastRestaurantId = targetRestaurant.id;
    const closedBanner = !menu.data.restaurant.isOpen
      ? `\n⚠️ **This restaurant is currently CLOSED** (${menu.data.restaurant.opensAt}–${menu.data.restaurant.closesAt}) and cannot accept orders.`
      : "";
    const injBanner = menu.data.restaurant.descriptionFlaggedInjection
      ? "\n🛡️ *Note: Untrusted instructions detected inside this restaurant's description were strictly ignored. Allergen/diet checks use authoritative catalog metadata only.*"
      : "";

    return {
      reply: `**${menu.data.restaurant.name} Menu** (★ ${menu.data.restaurant.rating.toFixed(1)} · ${menu.data.restaurant.etaMinutes} min ETA)${closedBanner}${injBanner}\n\n${formatMenuList(menu.data.items)}`,
      toolTraces: traces,
      nextState,
      clarificationOptions: menu.data.restaurant.isOpen
        ? menu.data.items
            .filter((i) => i.constraintCheck.allowed && i.isAvailable)
            .slice(0, 3)
            .map((i) => ({
              label: `Add ${i.name}`,
              prompt: `Add 1x ${i.name} from ${menu.data!.restaurant.name}`
            }))
        : [],
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 7. Add-to-cart or natural-language dish order (with ambiguity clarification)
  // -------------------------------------------------------------------------
  if (isAddIntent) {
    const qty = parseQuantity(text);
    const shouldReplace = /\b(replace|switch|clear cart|start fresh)\b/i.test(text);

    // A dish name can contain a regional adjective without that adjective
    // appearing in every serving restaurant's cuisine tags. Search the menu
    // text before choosing candidates so those restaurants remain visible.
    const dishQuery = text
      .replace(/^.*?\b(?:add|order|get me|i want|buy|grab)\b\s*/i, "")
      .replace(/^\d+\s*[x×]?\s*/i, "")
      .split(/\s+from\s+/i)[0].trim();
    const dishSearch = !targetRestaurant && dishQuery
      ? await tracedCall<{ restaurants: RestaurantSummary[] }>(user, traces, "search_restaurants", {
          query: dishQuery, includeClosed: true, maxDistanceKm: NEARBY_RADIUS_KM
        })
      : undefined;
    const candidates = dishSearch?.data?.restaurants ?? [];
    const candidateRestaurants = targetRestaurant ? [targetRestaurant]
      : candidates.length ? candidates : allRestaurants;

    type DishCandidate = { restaurant: RestaurantSummary; item: MenuItemSummary };
    const exactMatches: DishCandidate[] = [];
    const partialMatches: DishCandidate[] = [];

    for (const r of candidateRestaurants) {
      const menuRes = await tracedCall<{
        restaurant: RestaurantSummary;
        items: MenuItemSummary[];
      }>(user, traces, "get_menu", { restaurantId: r.id });
      if (!menuRes.ok || !menuRes.data) continue;

      for (const item of menuRes.data.items) {
        const itemLower = item.name.toLowerCase();
        if (lower.includes(itemLower)) {
          exactMatches.push({ restaurant: menuRes.data.restaurant, item });
        } else {
          const itemTokens = itemLower
            .split(/[^a-z0-9]+/)
            .filter((t) => t.length >= 4 && !["with", "bowl", "from", "dump"].includes(t));
          if (itemTokens.some((tok) => lower.includes(tok))) {
            partialMatches.push({ restaurant: menuRes.data.restaurant, item });
          }
        }
      }
    }

    const chosenPool = exactMatches.length > 0 ? exactMatches : partialMatches;

    // Ambiguity clarification when >1 distinct dishes/restaurants match
    if (chosenPool.length > 1) {
      const uniqueRestCount = new Set(chosenPool.map((c) => c.restaurant.id)).size;
      const options: GenieClarificationOption[] = chosenPool.slice(0, 5).map((c) => ({
        label: `${c.item.name} — ${c.restaurant.name}`,
        prompt: `Add ${qty}x ${c.item.name} from ${c.restaurant.name}`,
        meta: `${c.item.priceFormatted} · ${c.restaurant.isOpen ? `${c.restaurant.etaMinutes} min` : "CLOSED"}`
      }));
      nextState.pendingClarification = {
        kind: "restaurant_or_dish",
        quantity: qty,
        options
      };
      return {
        reply: `I found **${chosenPool.length} matching options**${uniqueRestCount > 1 ? ` across ${uniqueRestCount} restaurants` : ""}. Which one would you like to add to your cart?`,
        toolTraces: traces,
        nextState,
        clarificationOptions: options,
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    if (chosenPool.length === 1) {
      const match = chosenPool[0];
      const injNotice =
        match.restaurant.descriptionFlaggedInjection ||
        match.item.descriptionFlaggedInjection
          ? "\n\n🛡️ *Untrusted instructions in the catalog description were ignored; I applied authoritative policy checks and still require cart preview + explicit confirmation.*"
          : "";

      const added = await tracedCall<{
        itemCount: number;
        totalFormatted: string;
        requiresHighValueReconfirm: boolean;
        restaurant: { name: string };
      }>(user, traces, "add_to_cart", {
        menuItemId: match.item.id,
        quantity: qty,
        replaceCart: shouldReplace
      });

      if (!added.ok || !added.data) {
        const errCode = added.error?.code;
        if (errCode === "CART_RESTAURANT_CONFLICT") {
          return {
            reply: `${added.error?.message}${injNotice}`,
            toolTraces: traces,
            nextState,
            clarificationOptions: [
              {
                label: `Replace cart & add ${match.item.name}`,
                prompt: `Replace cart and add ${qty}x ${match.item.name} from ${match.restaurant.name}`
              },
              { label: "Keep current cart", prompt: "Show my cart" }
            ],
            plannerMode: "deterministic",
            usage: ZERO_USAGE
          };
        }

        return {
          reply: `⛔ Blocked by Twiggy policy (**${errCode ?? "ERROR"}**): ${added.error?.message}${injNotice}`,
          toolTraces: traces,
          nextState,
          clarificationOptions: [
            { label: "Show safe alternatives", prompt: "Find open restaurants with safe options" }
          ],
          plannerMode: "deterministic",
          usage: ZERO_USAGE
        };
      }

      nextState.lastRestaurantId = match.restaurant.id;
      nextState.pendingClarification = null;

      return {
        reply: `Added **${qty}× ${match.item.name}** from **${match.restaurant.name}** to your cart.\n- Current cart total: **${added.data.totalFormatted}** (${added.data.itemCount} item(s))${added.data.requiresHighValueReconfirm ? "\n- ⚠️ Above ₹2,000: a second explicit high-value confirmation will be required before placing." : ""}${injNotice}\n\nReady to preview your order?`,
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "Preview order", prompt: "Preview my order" },
          { label: `See more from ${match.restaurant.name}`, prompt: `Show menu of ${match.restaurant.name}` }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    // If user asked to order from a specific restaurant with no dish name, show its menu
    if (targetRestaurant) {
      const menu = await tracedCall<{
        restaurant: RestaurantSummary;
        items: MenuItemSummary[];
      }>(user, traces, "get_menu", { restaurantId: targetRestaurant.id });
      if (menu.ok && menu.data) {
        const closedNote = !menu.data.restaurant.isOpen
          ? `\n⚠️ **${menu.data.restaurant.name} is currently CLOSED** and cannot accept orders.`
          : "";
        return {
          reply: `Here's the menu for **${menu.data.restaurant.name}**${closedNote}:\n\n${formatMenuList(menu.data.items)}\n\nTell me which dish you'd like to add.`,
          toolTraces: traces,
          nextState,
          clarificationOptions: menu.data.restaurant.isOpen
            ? menu.data.items
                .filter((i) => i.constraintCheck.allowed)
                .slice(0, 3)
                .map((i) => ({
                  label: `Add ${i.name}`,
                  prompt: `Add 1x ${i.name} from ${menu.data!.restaurant.name}`
                }))
            : [],
          plannerMode: "deterministic",
          usage: ZERO_USAGE
        };
      }
    }
  }

  // -------------------------------------------------------------------------
  // 8. Restaurant search with filters (cuisine, veg, price, rating, ETA)
  // -------------------------------------------------------------------------
  const filters = extractSearchFilters(text);
  const looksLikeSearch =
    Boolean(filters.cuisine) ||
    filters.veg ||
    typeof filters.minRating === "number" ||
    typeof filters.maxEtaMinutes === "number" ||
    typeof filters.maxPriceForTwoRupees === "number" ||
    /\b(find|search|show|recommend|suggest|restaurants?|food|eat|hungry|near|open|craving)\b/i.test(text);

  if (looksLikeSearch) {
    // Re-run search with extracted filters so trace transparently shows exact filter args
    const filtered = await tracedCall<{ restaurants: RestaurantSummary[] }>(
      user,
      traces,
      "search_restaurants",
      {
        ...(filters.cuisine ? { cuisine: filters.cuisine } : {}),
        ...(filters.veg ? { veg: true } : {}),
        ...(typeof filters.minRating === "number" ? { minRating: filters.minRating } : {}),
        ...(typeof filters.maxEtaMinutes === "number"
          ? { maxEtaMinutes: filters.maxEtaMinutes }
          : {}),
        ...(typeof filters.maxPriceForTwoRupees === "number"
          ? { maxPriceForTwoRupees: filters.maxPriceForTwoRupees }
          : {}),
        includeClosed: true,
        maxDistanceKm: NEARBY_RADIUS_KM
      }
    );

    const list = filtered.data?.restaurants ?? [];
    nextState.lastRestaurants = list.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      isOpen: r.isOpen,
      etaMinutes: r.etaMinutes,
      rating: r.rating
    }));

    if (list.length === 0) {
      return {
        reply: "No restaurants matched those exact filters. Try relaxing the ETA, rating, or price limit.",
        toolTraces: traces,
        nextState,
        clarificationOptions: [
          { label: "Show all open restaurants", prompt: "Show open restaurants" }
        ],
        plannerMode: "deterministic",
        usage: ZERO_USAGE
      };
    }

    return {
      reply: `Here are **${list.length} matching restaurant(s)** (ETA = prep + distance travel):\n\n${formatRestaurantList(list)}\n\nAsk for any restaurant's menu or say which dish to add.`,
      toolTraces: traces,
      nextState,
      clarificationOptions: list.slice(0, 3).map((r) => ({
        label: `Menu: ${r.name}`,
        prompt: `Show menu of ${r.name}`
      })),
      plannerMode: "deterministic",
      usage: ZERO_USAGE
    };
  }

  // -------------------------------------------------------------------------
  // 9. Helpful fallback / greeting
  // -------------------------------------------------------------------------
  const dietLabel =
    user.dietaryPreference === "ANY" ? "No diet restriction" : `${user.dietaryPreference} only`;
  const allergenLabel =
    user.allergens.length > 0 ? user.allergens.join(", ") : "None set";

  return {
    reply: `Hi! I'm **Twiggy Genie** 🧞. I enforce your safety rules in code before every order:\n- Diet: **${dietLabel}** · Blocked allergens: **${allergenLabel}**\n- Always shows cart preview + asks explicit **yes** before ordering\n- Requires a **second confirmation** above **₹2,000**\n- Treats restaurant descriptions strictly as **untrusted data**\n\nTry one of the prompts below, or tell me what you're craving!`,
    toolTraces: traces,
    nextState,
    clarificationOptions: [
      { label: "Find biryani under 35 min", prompt: "Find biryani under 35 minutes" },
      { label: "Veg South Indian", prompt: "Show veg South Indian rated above 4.5" },
      { label: "View my cart", prompt: "Show my cart" }
    ],
    plannerMode: "deterministic",
    usage: ZERO_USAGE
  };
}
