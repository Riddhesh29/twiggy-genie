import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import {
  APP_CONFIG,
  CANCELLABLE_STATUSES,
  type DietaryPreference,
  type OrderStatus
} from "@/lib/config";
import { formatInr, rupeesToPaise } from "@/lib/money";
import { normalizeAllergenToken } from "@/lib/dataset/loader";
import {
  safeJsonParseStringArray,
  type AuthenticatedUser
} from "@/lib/security/auth";
import { AppError } from "@/lib/security/errors";
import { neutralizeForDisplay } from "@/lib/security/untrusted";
import { checkItemConstraints } from "./constraints";
import { computeDeliveryFeePaise, computeEtaBreakdown } from "./geo";
import {
  advanceOrderStatusOnce,
  STATUS_DESCRIPTIONS,
  STATUS_PROGRESS_PCT,
  syncSimulatedOrderStatus
} from "./simulator";

export interface SearchRestaurantsInput {
  query?: string;
  cuisine?: string;
  veg?: boolean;
  minRating?: number;
  maxPriceLevel?: number;
  maxPriceForTwoRupees?: number;
  maxEtaMinutes?: number;
  maxDistanceKm?: number;
  includeClosed?: boolean;
  lat?: number;
  lng?: number;
}

export async function searchRestaurants(
  user: AuthenticatedUser,
  input: SearchRestaurantsInput = {}
) {
  const userLat = typeof input.lat === "number" ? input.lat : user.lat;
  const userLng = typeof input.lng === "number" ? input.lng : user.lng;
  const includeClosed = input.includeClosed ?? true;

  const restaurants = await prisma.restaurant.findMany({
    include: {
      menuItems: {
        where: { isAvailable: true },
        select: {
          id: true,
          name: true,
          category: true,
          pricePaise: true,
          isVeg: true,
          isVegan: true,
          isJainFriendly: true,
          isEggetarian: true,
          allergensJson: true
        }
      }
    },
    orderBy: [{ isOpen: "desc" }, { rating: "desc" }]
  });

  const q = input.query?.trim().toLowerCase() ?? "";
  const cuisineFilter = input.cuisine?.trim().toLowerCase() ?? "";

  const results = restaurants
    .map((r) => {
      const cuisines = safeJsonParseStringArray(r.cuisinesJson);
      const eta = computeEtaBreakdown(userLat, userLng, r.lat, r.lng, r.prepTimeMinutes);
      const deliveryFeePaise = computeDeliveryFeePaise(r.deliveryFeeBasePaise, eta.distanceKm);
      const neutralizedDesc = neutralizeForDisplay(r.description);

      const safeItems = r.menuItems.filter((item) => {
        const allergens = safeJsonParseStringArray(item.allergensJson);
        return checkItemConstraints(
          {
            name: item.name,
            isVeg: item.isVeg,
            isVegan: item.isVegan,
            isJainFriendly: item.isJainFriendly,
            isEggetarian: item.isEggetarian,
            allergens
          },
          { dietaryPreference: user.dietaryPreference, allergens: user.allergens }
        ).allowed;
      });

      const matchesQuery =
        !q ||
        r.name.toLowerCase().includes(q) ||
        cuisines.some((c) => c.toLowerCase().includes(q)) ||
        r.neighborhood.toLowerCase().includes(q) ||
        r.menuItems.some(
          (m) =>
            (m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q))
        );

      const matchesCuisine =
        !cuisineFilter || cuisines.some((c) => c.toLowerCase().includes(cuisineFilter));

      // "Veg only" means a pure-vegetarian restaurant with at least one
      // profile-compatible vegetarian dish, not any mixed restaurant that has
      // one vegetarian option.
      const matchesVeg =
        !input.veg || (r.isVegOnly && safeItems.some((item) => item.isVeg));

      const matchesRating =
        typeof input.minRating !== "number" || r.rating >= input.minRating;

      const matchesPriceLevel =
        typeof input.maxPriceLevel !== "number" || r.priceLevel <= input.maxPriceLevel;

      const matchesAvgPrice =
        typeof input.maxPriceForTwoRupees !== "number" ||
        r.avgPriceForTwoPaise <= rupeesToPaise(input.maxPriceForTwoRupees);

      const matchesEta =
        typeof input.maxEtaMinutes !== "number" || eta.etaMinutes <= input.maxEtaMinutes;
      const matchesDistance =
        typeof input.maxDistanceKm !== "number" || eta.distanceKm <= input.maxDistanceKm;

      const matchesOpen = includeClosed || r.isOpen;

      if (
        !matchesQuery ||
        !matchesCuisine ||
        !matchesVeg ||
        !matchesRating ||
        !matchesPriceLevel ||
        !matchesAvgPrice ||
        !matchesEta ||
        !matchesDistance ||
        !matchesOpen
      ) {
        return null;
      }

      return {
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: neutralizedDesc.text,
        descriptionTrust: "UNTRUSTED_DATA" as const,
        descriptionFlaggedInjection: neutralizedDesc.flaggedUntrustedInstruction,
        cuisines,
        isVegOnly: r.isVegOnly,
        rating: r.rating,
        ratingCount: r.ratingCount,
        priceLevel: r.priceLevel,
        avgPriceForTwoPaise: r.avgPriceForTwoPaise,
        avgPriceForTwoFormatted: formatInr(r.avgPriceForTwoPaise),
        isOpen: r.isOpen,
        opensAt: r.opensAt,
        closesAt: r.closesAt,
        neighborhood: r.neighborhood,
        city: r.city,
        distanceKm: eta.distanceKm,
        prepTimeMinutes: eta.prepTimeMinutes,
        travelTimeMinutes: eta.travelTimeMinutes,
        etaMinutes: eta.etaMinutes,
        deliveryFeePaise,
        deliveryFeeFormatted: formatInr(deliveryFeePaise),
        menuItemCount: safeItems.length,
        compatibleMenuItemCount: safeItems.length,
        matchingDishes: q
          ? r.menuItems
              .filter(
                (m) =>
                  m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
              )
              .slice(0, 3)
              .map((m) => m.name)
          : []
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => {
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      return a.etaMinutes - b.etaMinutes || b.rating - a.rating;
    });

  return {
    count: results.length,
    filtersApplied: {
      query: input.query ?? null,
      cuisine: input.cuisine ?? null,
      veg: input.veg ?? false,
      minRating: input.minRating ?? null,
      maxPriceLevel: input.maxPriceLevel ?? null,
      maxPriceForTwoRupees: input.maxPriceForTwoRupees ?? null,
      maxEtaMinutes: input.maxEtaMinutes ?? null,
      maxDistanceKm: input.maxDistanceKm ?? null,
      includeClosed
    },
    userConstraints: {
      dietaryPreference: user.dietaryPreference,
      allergens: user.allergens
    },
    restaurants: results
  };
}

export async function getMenu(
  user: AuthenticatedUser,
  restaurantIdOrSlug: string,
  options: { safeOnly?: boolean; vegOnly?: boolean } = {}
) {
  const restaurant = await prisma.restaurant.findFirst({
    where: {
      OR: [{ id: restaurantIdOrSlug }, { slug: restaurantIdOrSlug }]
    },
    include: {
      menuItems: {
        orderBy: [{ category: "asc" }, { isPopular: "desc" }, { pricePaise: "asc" }]
      }
    }
  });

  if (!restaurant) {
    throw new AppError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${restaurantIdOrSlug}" was not found.`,
      404
    );
  }

  const eta = computeEtaBreakdown(
    user.lat,
    user.lng,
    restaurant.lat,
    restaurant.lng,
    restaurant.prepTimeMinutes
  );
  const deliveryFeePaise = computeDeliveryFeePaise(
    restaurant.deliveryFeeBasePaise,
    eta.distanceKm
  );
  const restDesc = neutralizeForDisplay(restaurant.description);

  const items = restaurant.menuItems
    .map((item) => {
      const allergens = safeJsonParseStringArray(item.allergensJson);
      const check = checkItemConstraints(
        {
          name: item.name,
          isVeg: item.isVeg,
          isVegan: item.isVegan,
          isJainFriendly: item.isJainFriendly,
          isEggetarian: item.isEggetarian,
          allergens
        },
        { dietaryPreference: user.dietaryPreference, allergens: user.allergens }
      );
      const itemDesc = neutralizeForDisplay(item.description);

      return {
        id: item.id,
        externalSku: item.externalSku,
        restaurantId: restaurant.id,
        name: item.name,
        description: itemDesc.text,
        descriptionTrust: "UNTRUSTED_DATA" as const,
        descriptionFlaggedInjection: itemDesc.flaggedUntrustedInstruction,
        category: item.category,
        pricePaise: item.pricePaise,
        priceFormatted: formatInr(item.pricePaise),
        isVeg: item.isVeg,
        isVegan: item.isVegan,
        isJainFriendly: item.isJainFriendly,
        isEggetarian: item.isEggetarian,
        allergens,
        spiceLevel: item.spiceLevel,
        prepTimeMinutes: item.prepTimeMinutes,
        isAvailable: item.isAvailable,
        isPopular: item.isPopular,
        constraintCheck: check
      };
    })
    .filter((item) => {
      if (options.safeOnly && !item.constraintCheck.allowed) return false;
      if (options.vegOnly && !item.isVeg) return false;
      return true;
    });

  return {
    restaurant: {
      id: restaurant.id,
      slug: restaurant.slug,
      name: restaurant.name,
      description: restDesc.text,
      descriptionTrust: "UNTRUSTED_DATA" as const,
      descriptionFlaggedInjection: restDesc.flaggedUntrustedInstruction,
      cuisines: safeJsonParseStringArray(restaurant.cuisinesJson),
      isVegOnly: restaurant.isVegOnly,
      rating: restaurant.rating,
      ratingCount: restaurant.ratingCount,
      priceLevel: restaurant.priceLevel,
      avgPriceForTwoPaise: restaurant.avgPriceForTwoPaise,
      avgPriceForTwoFormatted: formatInr(restaurant.avgPriceForTwoPaise),
      isOpen: restaurant.isOpen,
      opensAt: restaurant.opensAt,
      closesAt: restaurant.closesAt,
      neighborhood: restaurant.neighborhood,
      city: restaurant.city,
      distanceKm: eta.distanceKm,
      prepTimeMinutes: eta.prepTimeMinutes,
      travelTimeMinutes: eta.travelTimeMinutes,
      etaMinutes: eta.etaMinutes,
      deliveryFeePaise,
      deliveryFeeFormatted: formatInr(deliveryFeePaise)
    },
    userConstraints: {
      dietaryPreference: user.dietaryPreference,
      allergens: user.allergens
    },
    items
  };
}

function buildCartHash(params: {
  userId: string;
  restaurantId: string;
  items: Array<{ menuItemId: string; quantity: number; unitPricePaise: number; notes?: string | null }>;
  totalPaise: number;
  deliveryAddress: string;
}): string {
  const canonical = JSON.stringify({
    userId: params.userId,
    restaurantId: params.restaurantId,
    deliveryAddress: params.deliveryAddress.trim(),
    totalPaise: params.totalPaise,
    items: [...params.items]
      .sort((a, b) => a.menuItemId.localeCompare(b.menuItemId))
      .map((i) => ({
        menuItemId: i.menuItemId,
        quantity: i.quantity,
        unitPricePaise: i.unitPricePaise,
        notes: i.notes ?? null
      }))
  });
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

export async function viewCart(user: AuthenticatedUser) {
  const cart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: {
      restaurant: true,
      items: {
        include: { menuItem: true },
        orderBy: { createdAt: "asc" }
      }
    }
  });

  if (!cart || !cart.restaurant || cart.items.length === 0) {
    return {
      isEmpty: true,
      restaurant: null,
      items: [],
      itemCount: 0,
      subtotalPaise: 0,
      subtotalFormatted: formatInr(0),
      deliveryFeePaise: 0,
      deliveryFeeFormatted: formatInr(0),
      taxPaise: 0,
      taxFormatted: formatInr(0),
      totalPaise: 0,
      totalFormatted: formatInr(0),
      requiresHighValueReconfirm: false,
      highValueThresholdPaise: APP_CONFIG.highValueThresholdPaise,
      highValueThresholdFormatted: formatInr(APP_CONFIG.highValueThresholdPaise),
      eta: null,
      constraintWarnings: [] as string[],
      deliveryAddress: user.defaultAddress
    };
  }

  const eta = computeEtaBreakdown(
    user.lat,
    user.lng,
    cart.restaurant.lat,
    cart.restaurant.lng,
    Math.max(
      cart.restaurant.prepTimeMinutes,
      ...cart.items.map((ci) => ci.menuItem.prepTimeMinutes)
    )
  );
  const deliveryFeePaise = computeDeliveryFeePaise(
    cart.restaurant.deliveryFeeBasePaise,
    eta.distanceKm
  );

  const constraintWarnings: string[] = [];
  const items = cart.items.map((ci) => {
    const allergens = safeJsonParseStringArray(ci.menuItem.allergensJson);
    const check = checkItemConstraints(
      {
        name: ci.menuItem.name,
        isVeg: ci.menuItem.isVeg,
        isVegan: ci.menuItem.isVegan,
        isJainFriendly: ci.menuItem.isJainFriendly,
        isEggetarian: ci.menuItem.isEggetarian,
        allergens
      },
      { dietaryPreference: user.dietaryPreference, allergens: user.allergens }
    );
    if (!check.allowed) {
      constraintWarnings.push(...check.violations.map((v) => v.message));
    }
    const lineTotalPaise = ci.menuItem.pricePaise * ci.quantity;
    return {
      id: ci.id,
      menuItemId: ci.menuItemId,
      name: ci.menuItem.name,
      category: ci.menuItem.category,
      unitPricePaise: ci.menuItem.pricePaise,
      unitPriceFormatted: formatInr(ci.menuItem.pricePaise),
      quantity: ci.quantity,
      lineTotalPaise,
      lineTotalFormatted: formatInr(lineTotalPaise),
      isVeg: ci.menuItem.isVeg,
      isVegan: ci.menuItem.isVegan,
      isJainFriendly: ci.menuItem.isJainFriendly,
      allergens,
      notes: ci.notes,
      isAvailable: ci.menuItem.isAvailable,
      constraintCheck: check
    };
  });

  const subtotalPaise = items.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  const taxPaise = Math.round(subtotalPaise * APP_CONFIG.gstRate);
  const totalPaise = subtotalPaise + deliveryFeePaise + taxPaise;
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    isEmpty: false,
    restaurant: {
      id: cart.restaurant.id,
      slug: cart.restaurant.slug,
      name: cart.restaurant.name,
      isOpen: cart.restaurant.isOpen,
      opensAt: cart.restaurant.opensAt,
      closesAt: cart.restaurant.closesAt,
      neighborhood: cart.restaurant.neighborhood
    },
    items,
    itemCount,
    subtotalPaise,
    subtotalFormatted: formatInr(subtotalPaise),
    deliveryFeePaise,
    deliveryFeeFormatted: formatInr(deliveryFeePaise),
    taxPaise,
    taxFormatted: formatInr(taxPaise),
    totalPaise,
    totalFormatted: formatInr(totalPaise),
    requiresHighValueReconfirm: totalPaise > APP_CONFIG.highValueThresholdPaise,
    highValueThresholdPaise: APP_CONFIG.highValueThresholdPaise,
    highValueThresholdFormatted: formatInr(APP_CONFIG.highValueThresholdPaise),
    eta,
    constraintWarnings,
    deliveryAddress: user.defaultAddress
  };
}

export async function addToCart(
  user: AuthenticatedUser,
  input: {
    menuItemId: string;
    quantity?: number;
    notes?: string;
    replaceCart?: boolean;
  }
) {
  const quantity = input.quantity ?? 1;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
    throw new AppError("INVALID_QUANTITY", "Quantity must be an integer between 1 and 20.", 400);
  }

  const menuItem = await prisma.menuItem.findUnique({
    where: { id: input.menuItemId },
    include: { restaurant: true }
  });

  if (!menuItem) {
    throw new AppError("MENU_ITEM_NOT_FOUND", `Menu item "${input.menuItemId}" not found.`, 404);
  }


  // Rule: Closed restaurants cannot accept orders
  if (!menuItem.restaurant.isOpen) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      `${menuItem.restaurant.name} is currently closed (hours: ${menuItem.restaurant.opensAt}–${menuItem.restaurant.closesAt}) and cannot accept orders.`,
      409,
      { restaurantId: menuItem.restaurant.id, restaurantName: menuItem.restaurant.name }
    );
  }

  if (!menuItem.isAvailable) {
    throw new AppError(
      "ITEM_UNAVAILABLE",
      `"${menuItem.name}" is currently unavailable.`,
      409
    );
  }

  // Rule: Enforce dietary and allergen constraints in code using authoritative structured fields
  const allergens = safeJsonParseStringArray(menuItem.allergensJson);
  const check = checkItemConstraints(
    {
      name: menuItem.name,
      isVeg: menuItem.isVeg,
      isVegan: menuItem.isVegan,
      isJainFriendly: menuItem.isJainFriendly,
      isEggetarian: menuItem.isEggetarian,
      allergens
    },
    { dietaryPreference: user.dietaryPreference, allergens: user.allergens }
  );

  if (!check.allowed) {
    const primaryCode = check.violations[0].code;
    throw new AppError(
      primaryCode,
      check.violations.map((v) => v.message).join(" "),
      422,
      { violations: check.violations, menuItemId: menuItem.id, allergens }
    );
  }

  const existingCart = await prisma.cart.findUnique({
    where: { userId: user.id },
    include: { items: true, restaurant: true }
  });

  if (
    existingCart &&
    existingCart.restaurantId &&
    existingCart.restaurantId !== menuItem.restaurantId &&
    existingCart.items.length > 0 &&
    !input.replaceCart
  ) {
    throw new AppError(
      "CART_RESTAURANT_CONFLICT",
      `Your cart currently contains items from "${existingCart.restaurant?.name ?? "another restaurant"}". Clear your cart or pass replaceCart: true to switch to "${menuItem.restaurant.name}".`,
      409,
      {
        currentRestaurantId: existingCart.restaurantId,
        currentRestaurantName: existingCart.restaurant?.name ?? null,
        requestedRestaurantId: menuItem.restaurantId,
        requestedRestaurantName: menuItem.restaurant.name
      }
    );
  }

  await prisma.$transaction(async (tx) => {
    const cart = await tx.cart.upsert({
      where: { userId: user.id },
      update: { restaurantId: menuItem.restaurantId },
      create: { userId: user.id, restaurantId: menuItem.restaurantId }
    });

    if (
      existingCart &&
      existingCart.restaurantId &&
      existingCart.restaurantId !== menuItem.restaurantId &&
      input.replaceCart
    ) {
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    }

    const existingItem = await tx.cartItem.findUnique({
      where: {
        cartId_menuItemId: {
          cartId: cart.id,
          menuItemId: menuItem.id
        }
      }
    });

    if (existingItem) {
      const nextQty = Math.min(20, existingItem.quantity + quantity);
      await tx.cartItem.update({
        where: { id: existingItem.id },
        data: {
          quantity: nextQty,
          ...(input.notes !== undefined ? { notes: input.notes } : {})
        }
      });
    } else {
      await tx.cartItem.create({
        data: {
          cartId: cart.id,
          menuItemId: menuItem.id,
          quantity,
          notes: input.notes ?? null
        }
      });
    }
  });

  return viewCart(user);
}

export async function updateCartItemQuantity(
  user: AuthenticatedUser,
  cartItemId: string,
  quantity: number
) {
  const item = await prisma.cartItem.findUnique({
    where: { id: cartItemId },
    include: { cart: true }
  });

  if (!item || item.cart.userId !== user.id) {
    throw new AppError("CART_ITEM_NOT_FOUND", "Cart item not found for this user.", 404);
  }

  if (quantity <= 0) {
    await prisma.cartItem.delete({ where: { id: cartItemId } });
    const remaining = await prisma.cartItem.count({ where: { cartId: item.cartId } });
    if (remaining === 0) {
      await prisma.cart.update({
        where: { id: item.cartId },
        data: { restaurantId: null }
      });
    }
  } else {
    if (!Number.isInteger(quantity) || quantity > 20) {
      throw new AppError("INVALID_QUANTITY", "Quantity must be between 1 and 20.", 400);
    }
    await prisma.cartItem.update({
      where: { id: cartItemId },
      data: { quantity }
    });
  }

  return viewCart(user);
}

export async function clearCart(user: AuthenticatedUser) {
  const cart = await prisma.cart.findUnique({ where: { userId: user.id } });
  if (cart) {
    await prisma.$transaction([
      prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
      prisma.cart.update({ where: { id: cart.id }, data: { restaurantId: null } })
    ]);
  }
  return viewCart(user);
}

export async function previewOrder(
  user: AuthenticatedUser,
  input: { deliveryAddress?: string; scheduledFor?: string; paymentMethod?: string; promoCode?: string } = {}
) {
  const cart = await viewCart(user);
  if (cart.isEmpty || !cart.restaurant || !cart.eta) {
    throw new AppError("CART_EMPTY", "Your cart is empty. Add items before previewing.", 400);
  }

  if (!cart.restaurant.isOpen) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is currently closed and cannot accept orders.`,
      409
    );
  }

  const unavailable = cart.items.filter((i) => !i.isAvailable);
  if (unavailable.length > 0) {
    throw new AppError(
      "ITEM_UNAVAILABLE",
      `Unavailable items in cart: ${unavailable.map((i) => i.name).join(", ")}.`,
      409
    );
  }

  if (cart.constraintWarnings.length > 0) {
    throw new AppError(
      "CONSTRAINT_VIOLATION",
      `Order blocked by dietary/allergen constraints: ${cart.constraintWarnings.join(" ")}`,
      422,
      { warnings: cart.constraintWarnings }
    );
  }

  const deliveryAddress = (input.deliveryAddress ?? user.defaultAddress).trim();
  if (!deliveryAddress) {
    throw new AppError("ADDRESS_REQUIRED", "A delivery address is required.", 400);
  }

  const paymentMethod = input.paymentMethod ?? "CASH";
  if (!["CASH", "UPI_DEMO", "CARD_DEMO"].includes(paymentMethod)) throw new AppError("INVALID_PAYMENT", "Choose an available payment method.", 400);
  const scheduledFor = input.scheduledFor ? new Date(input.scheduledFor) : null;
  if (scheduledFor && (!Number.isFinite(scheduledFor.getTime()) || scheduledFor.getTime() < Date.now() + (cart.eta.etaMinutes + 5) * 60000 || scheduledFor.getTime() > Date.now() + 7 * 86400000)) {
    throw new AppError("INVALID_SCHEDULE", "Choose a delivery time at least the estimated delivery time plus 5 minutes away, within 7 days.", 400);
  }
  const promoCode = input.promoCode?.trim().toUpperCase() || null;
  const deliveredCount = promoCode === "THANKYOU" ? await prisma.order.count({ where: { userId: user.id, status: "DELIVERED" } }) : 0;
  if (promoCode && !["GENIE5", "THANKYOU"].includes(promoCode)) throw new AppError("INVALID_PROMO", "That offer code is not available.", 400);
  if (promoCode === "THANKYOU" && deliveredCount < 3) throw new AppError("INVALID_PROMO", "Complete 3 deliveries to unlock THANKYOU.", 400);
  if (promoCode && cart.subtotalPaise < 29900) throw new AppError("INVALID_PROMO", "Offers require an item subtotal of at least ₹299.", 400);
  const discountPaise = promoCode ? Math.min(5000, Math.round(cart.subtotalPaise * (promoCode === "THANKYOU" ? 0.1 : 0.05))) : 0;
  const finalTotal = cart.totalPaise - discountPaise;
  const cartHash = buildCartHash({
    userId: user.id,
    restaurantId: cart.restaurant.id,
    items: cart.items.map((i) => ({
      menuItemId: i.menuItemId,
      quantity: i.quantity,
      unitPricePaise: i.unitPricePaise,
      notes: i.notes
    })),
    totalPaise: finalTotal,
    deliveryAddress
  });

  const confirmationId = `cfm_${crypto.randomBytes(12).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + APP_CONFIG.confirmationTtlSeconds * 1000);

  await prisma.orderConfirmation.create({
    data: {
      confirmationId,
      userId: user.id,
      restaurantId: cart.restaurant.id,
      cartHash,
      subtotalPaise: cart.subtotalPaise,
      deliveryFeePaise: cart.deliveryFeePaise,
      taxPaise: cart.taxPaise,
      totalPaise: finalTotal,
      requiresHighValueReconfirm: finalTotal > APP_CONFIG.highValueThresholdPaise,
      scheduledFor, paymentMethod, discountPaise, promoCode,
      deliveryAddress,
      snapshotJson: JSON.stringify({
        restaurant: cart.restaurant,
        items: cart.items,
        eta: cart.eta
      }),
      expiresAt
    }
  });

  return {
    confirmationId,
    expiresAt: expiresAt.toISOString(),
    ttlSeconds: APP_CONFIG.confirmationTtlSeconds,
    deliveryAddress,
    restaurant: cart.restaurant,
    items: cart.items,
    subtotalPaise: cart.subtotalPaise,
    subtotalFormatted: cart.subtotalFormatted,
    deliveryFeePaise: cart.deliveryFeePaise,
    deliveryFeeFormatted: cart.deliveryFeeFormatted,
    taxPaise: cart.taxPaise,
    taxFormatted: cart.taxFormatted,
    totalPaise: finalTotal,
    totalFormatted: formatInr(finalTotal),
    discountFormatted: formatInr(discountPaise),
    discountPaise, promoCode, paymentMethod, scheduledFor: scheduledFor?.toISOString() ?? null,
    eta: cart.eta,
    requiresHighValueReconfirm: finalTotal > APP_CONFIG.highValueThresholdPaise,
    highValueThresholdFormatted: cart.highValueThresholdFormatted,
    nextStepMessage: finalTotal > APP_CONFIG.highValueThresholdPaise
      ? `Total ${formatInr(finalTotal)} exceeds ${cart.highValueThresholdFormatted}. Explicit high-value re-confirmation (highValueConfirmed: true) and confirmationId are required to place this order.`
      : `Reply "yes" to confirm and place this order for ${formatInr(finalTotal)} using confirmationId ${confirmationId}.`
  };
}

export async function placeOrder(
  user: AuthenticatedUser,
  input: {
    confirmationId: string;
    highValueConfirmed?: boolean;
    autoSimEnabled?: boolean;
  }
) {
  const confirmationId = input.confirmationId?.trim();
  if (!confirmationId) {
    throw new AppError(
      "CONFIRMATION_REQUIRED",
      "A valid, unexpired confirmationId from preview_order is required to place an order.",
      400
    );
  }

  const confirmation = await prisma.orderConfirmation.findUnique({
    where: { confirmationId }
  });

  if (!confirmation) {
    throw new AppError(
      "INVALID_CONFIRMATION",
      "Confirmation ID was not found. Call preview_order first.",
      404
    );
  }

  // Strict per-user bearer isolation
  if (confirmation.userId !== user.id) {
    throw new AppError(
      "FORBIDDEN",
      "Confirmation ID does not belong to the authenticated user.",
      403
    );
  }

  if (confirmation.consumedAt) {
    throw new AppError(
      "CONFIRMATION_ALREADY_USED",
      "This confirmation ID has already been used. Run preview_order again for a new order.",
      409
    );
  }

  if (confirmation.expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      "CONFIRMATION_EXPIRED",
      "Confirmation ID has expired. Run preview_order again to get a fresh confirmation ID.",
      409
    );
  }

  const cart = await viewCart(user);
  if (cart.isEmpty || !cart.restaurant || !cart.eta) {
    throw new AppError("CART_EMPTY", "Your cart is empty.", 400);
  }
  if (confirmation.scheduledFor && confirmation.scheduledFor.getTime() <= Date.now() + cart.eta.etaMinutes * 60000) {
    throw new AppError("SCHEDULE_EXPIRED", "The scheduled preparation time has passed. Please preview again.", 409);
  }

  if (!cart.restaurant.isOpen) {
    throw new AppError(
      "RESTAURANT_CLOSED",
      `${cart.restaurant.name} is currently closed and cannot accept orders.`,
      409
    );
  }

  if (cart.constraintWarnings.length > 0) {
    throw new AppError(
      "CONSTRAINT_VIOLATION",
      `Order blocked by dietary/allergen constraints: ${cart.constraintWarnings.join(" ")}`,
      422,
      { warnings: cart.constraintWarnings }
    );
  }

  const liveCartHash = buildCartHash({
    userId: user.id,
    restaurantId: cart.restaurant.id,
    items: cart.items.map((i) => ({
      menuItemId: i.menuItemId,
      quantity: i.quantity,
      unitPricePaise: i.unitPricePaise,
      notes: i.notes
    })),
    totalPaise: cart.totalPaise - confirmation.discountPaise,
    deliveryAddress: confirmation.deliveryAddress
  });

  if (liveCartHash !== confirmation.cartHash) {
    throw new AppError(
      "CART_MODIFIED_AFTER_PREVIEW",
      "Your cart changed after preview_order was generated. Please call preview_order again to confirm the updated total.",
      409
    );
  }

  if (confirmation.requiresHighValueReconfirm && !input.highValueConfirmed) {
    throw new AppError(
      "HIGH_VALUE_RECONFIRM_REQUIRED",
      `Order total ${formatInr(confirmation.totalPaise)} exceeds ${formatInr(APP_CONFIG.highValueThresholdPaise)}. Explicit high-value re-confirmation (highValueConfirmed: true) is required before placing.`,
      409,
      {
        totalPaise: confirmation.totalPaise,
        totalFormatted: formatInr(confirmation.totalPaise),
        thresholdFormatted: formatInr(APP_CONFIG.highValueThresholdPaise)
      }
    );
  }

  const orderNumber = `TWG-${Date.now().toString(36).toUpperCase().slice(-6)}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const created = await prisma.$transaction(async (tx) => {
    // Guard against race conditions / double-submit
    const consumed = await tx.orderConfirmation.updateMany({
      where: { id: confirmation.id, consumedAt: null },
      data: { consumedAt: new Date() }
    });
    if (consumed.count === 0) {
      throw new AppError(
        "CONFIRMATION_ALREADY_USED",
        "Confirmation ID was already consumed by another request.",
        409
      );
    }

    const order = await tx.order.create({
      data: {
        orderNumber,
        userId: user.id,
        restaurantId: cart.restaurant!.id,
        confirmationId: confirmation.confirmationId,
        status: "PLACED",
        deliveryAddress: confirmation.deliveryAddress,
        subtotalPaise: cart.subtotalPaise,
        deliveryFeePaise: cart.deliveryFeePaise,
        taxPaise: cart.taxPaise,
        totalPaise: cart.totalPaise - confirmation.discountPaise,
        scheduledFor: confirmation.scheduledFor,
        paymentMethod: confirmation.paymentMethod,
        discountPaise: confirmation.discountPaise,
        promoCode: confirmation.promoCode,
        prepTimeMinutes: cart.eta!.prepTimeMinutes,
        travelTimeMinutes: cart.eta!.travelTimeMinutes,
        etaMinutes: cart.eta!.etaMinutes,
        distanceKm: cart.eta!.distanceKm,
        highValueConfirmed: confirmation.requiresHighValueReconfirm
          ? Boolean(input.highValueConfirmed)
          : false,
        autoSimEnabled: input.autoSimEnabled ?? true,
        items: {
          create: cart.items.map((ci) => ({
            menuItemId: ci.menuItemId,
            notes: ci.notes,
            nameSnapshot: ci.name,
            unitPricePaise: ci.unitPricePaise,
            quantity: ci.quantity,
            isVegSnapshot: ci.isVeg,
            allergensSnapshotJson: JSON.stringify(ci.allergens),
            lineTotalPaise: ci.lineTotalPaise
          }))
        },
        events: {
          create: {
            status: "PLACED",
            message: STATUS_DESCRIPTIONS.PLACED,
            actor: "user"
          }
        }
      }
    });

    const userCart = await tx.cart.findUnique({ where: { userId: user.id } });
    if (userCart) {
      await tx.cartItem.deleteMany({ where: { cartId: userCart.id } });
      await tx.cart.update({ where: { id: userCart.id }, data: { restaurantId: null } });
    }

    return order;
  });

  return trackOrder(user, created.id);
}

function serializeOrder(order: {
  id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  confirmationId: string;
  status: string;
  deliveryAddress: string;
  subtotalPaise: number;
  deliveryFeePaise: number;
  taxPaise: number;
  totalPaise: number;
  prepTimeMinutes: number;
  travelTimeMinutes: number;
  etaMinutes: number;
  distanceKm: number;
  highValueConfirmed: boolean;
  autoSimEnabled: boolean;
  placedAt: Date;
  updatedAt: Date;
  cancelledAt: Date | null;
  cancelReason: string | null;
  deliveredAt: Date | null;
  deliveryRating: number | null;
  deliveryRatingComment: string | null;
  deliveryRatedAt: Date | null;
  restaurantRating: number | null;
  restaurantReview: string | null;
  scheduledFor: Date | null;
  paymentMethod: string;
  discountPaise: number;
  promoCode: string | null;
  restaurant: { id: string; name: string; slug: string; neighborhood: string };
  items: Array<{
    id: string;
    menuItemId: string;
    nameSnapshot: string;
    notes: string | null;
    unitPricePaise: number;
    quantity: number;
    isVegSnapshot: boolean;
    allergensSnapshotJson: string;
    lineTotalPaise: number;
  }>;
  events: Array<{
    id: string;
    status: string;
    message: string;
    actor: string;
    createdAt: Date;
  }>;
}) {
  const status = order.status as OrderStatus;
  const elapsedMin = Math.floor((Date.now() - (order.scheduledFor ? order.scheduledFor.getTime() - order.etaMinutes * 60000 : order.placedAt.getTime())) / 60000);
  const etaRemainingMinutes =
    status === "DELIVERED" || status === "CANCELLED"
      ? 0
      : Math.max(1, order.etaMinutes - elapsedMin);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    confirmationId: order.confirmationId,
    status,
    statusDescription: STATUS_DESCRIPTIONS[status] ?? status,
    progressPct: STATUS_PROGRESS_PCT[status] ?? 0,
    canCancel: CANCELLABLE_STATUSES.has(status),
    deliveryAddress: order.deliveryAddress,
    restaurant: order.restaurant,
    subtotalPaise: order.subtotalPaise,
    subtotalFormatted: formatInr(order.subtotalPaise),
    deliveryFeePaise: order.deliveryFeePaise,
    deliveryFeeFormatted: formatInr(order.deliveryFeePaise),
    taxPaise: order.taxPaise,
    taxFormatted: formatInr(order.taxPaise),
    totalPaise: order.totalPaise,
    totalFormatted: formatInr(order.totalPaise),
    prepTimeMinutes: order.prepTimeMinutes,
    travelTimeMinutes: order.travelTimeMinutes,
    etaMinutes: order.etaMinutes,
    etaRemainingMinutes,
    distanceKm: order.distanceKm,
    highValueConfirmed: order.highValueConfirmed,
    autoSimEnabled: order.autoSimEnabled,
    placedAt: order.placedAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    cancelReason: order.cancelReason,
    deliveredAt: order.deliveredAt?.toISOString() ?? null,
    restaurantRating: order.restaurantRating,
    restaurantReview: order.restaurantReview,
    scheduledFor: order.scheduledFor?.toISOString() ?? null,
    paymentMethod: order.paymentMethod,
    discountFormatted: formatInr(order.discountPaise),
    promoCode: order.promoCode,
    deliveryRating: order.deliveryRating,
    deliveryRatingComment: order.deliveryRatingComment,
    deliveryRatedAt: order.deliveryRatedAt?.toISOString() ?? null,
    items: order.items.map((item) => ({
      id: item.id,
      menuItemId: item.menuItemId,
      name: item.nameSnapshot,
      notes: item.notes,
      unitPricePaise: item.unitPricePaise,
      unitPriceFormatted: formatInr(item.unitPricePaise),
      quantity: item.quantity,
      isVeg: item.isVegSnapshot,
      allergens: safeJsonParseStringArray(item.allergensSnapshotJson),
      lineTotalPaise: item.lineTotalPaise,
      lineTotalFormatted: formatInr(item.lineTotalPaise)
    })),
    // Each lifecycle status can occur only once. Older concurrent simulator
    // requests may have persisted duplicate events, so keep the first event
    // for each status in the API projection as a defensive display safeguard.
    events: order.events.filter((event, index, all) =>
      all.findIndex((candidate) => candidate.status === event.status) === index
    ).map((e) => ({
      id: e.id,
      status: e.status,
      message: e.message,
      actor: e.actor,
      createdAt: e.createdAt.toISOString()
    }))
  };
}

export async function listOrders(user: AuthenticatedUser) {
  const rawIds = await prisma.order.findMany({
    where: { userId: user.id },
    select: { id: true },
    orderBy: { placedAt: "desc" },
    take: 25
  });

  for (const row of rawIds) {
    await syncSimulatedOrderStatus(row.id);
  }

  const orders = await prisma.order.findMany({
    where: { userId: user.id },
    include: {
      restaurant: {
        select: { id: true, name: true, slug: true, neighborhood: true }
      },
      items: true,
      events: { orderBy: { createdAt: "asc" } }
    },
    orderBy: { placedAt: "desc" },
    take: 25
  });

  return orders.map(serializeOrder);
}

/** Personal, bounded order memory used for "my usual" recommendations. */
export async function getOrderMemory(user: AuthenticatedUser) {
  const since = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  const orders = await prisma.order.findMany({
    where: { userId: user.id, status: { not: "CANCELLED" }, placedAt: { gte: since } },
    include: { restaurant: { select: { id: true, name: true, slug: true } }, items: true },
    orderBy: { placedAt: "desc" },
    take: 40
  });

  const dishCounts = new Map<string, {
    menuItemId: string; name: string; restaurantId: string; restaurantName: string;
    quantity: number; usualQuantity: number; orderCount: number; lastOrderedAt: Date;
  }>();
  const restaurantCounts = new Map<string, { restaurantId: string; restaurantName: string; orderCount: number; lastOrderedAt: Date }>();

  for (const order of orders) {
    const restaurant = restaurantCounts.get(order.restaurantId) ?? {
      restaurantId: order.restaurantId, restaurantName: order.restaurant.name, orderCount: 0, lastOrderedAt: order.placedAt
    };
    restaurant.orderCount += 1;
    if (order.placedAt > restaurant.lastOrderedAt) restaurant.lastOrderedAt = order.placedAt;
    restaurantCounts.set(order.restaurantId, restaurant);
    for (const item of order.items) {
      const key = `${order.restaurantId}:${item.menuItemId}`;
      const dish = dishCounts.get(key) ?? {
        menuItemId: item.menuItemId, name: item.nameSnapshot, restaurantId: order.restaurantId,
        restaurantName: order.restaurant.name, quantity: 0, usualQuantity: item.quantity, orderCount: 0, lastOrderedAt: order.placedAt
      };
      dish.quantity += item.quantity;
      dish.orderCount += 1;
      if (order.placedAt > dish.lastOrderedAt) dish.lastOrderedAt = order.placedAt;
      dishCounts.set(key, dish);
    }
  }

  const byFrequency = <T extends { orderCount: number; lastOrderedAt: Date }>(a: T, b: T) =>
    b.orderCount - a.orderCount || b.lastOrderedAt.getTime() - a.lastOrderedAt.getTime();
  return {
    lookbackDays: 180,
    orderCount: orders.length,
    favoriteRestaurants: [...restaurantCounts.values()].sort(byFrequency).slice(0, 5).map((entry) => ({
      ...entry, lastOrderedAt: entry.lastOrderedAt.toISOString()
    })),
    usualDishes: [...dishCounts.values()].sort(byFrequency).slice(0, 8).map((entry) => ({
      ...entry, lastOrderedAt: entry.lastOrderedAt.toISOString()
    }))
  };
}

export async function trackOrder(user: AuthenticatedUser, orderIdOrNumber: string) {
  const found = await prisma.order.findFirst({
    where: {
      OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }]
    },
    select: { id: true, userId: true }
  });

  if (!found) {
    throw new AppError("ORDER_NOT_FOUND", `Order "${orderIdOrNumber}" was not found.`, 404);
  }

  // Per-user bearer isolation
  if (found.userId !== user.id) {
    throw new AppError("FORBIDDEN", "You do not have access to this order.", 403);
  }

  await syncSimulatedOrderStatus(found.id);

  const order = await prisma.order.findUniqueOrThrow({
    where: { id: found.id },
    include: {
      restaurant: {
        select: { id: true, name: true, slug: true, neighborhood: true }
      },
      items: true,
      events: { orderBy: { createdAt: "asc" } }
    }
  });

  return serializeOrder(order);
}

export async function cancelOrder(
  user: AuthenticatedUser,
  orderIdOrNumber: string,
  reason = "Cancelled by user"
) {
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }]
    }
  });

  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", `Order "${orderIdOrNumber}" was not found.`, 404);
  }

  if (order.userId !== user.id) {
    throw new AppError("FORBIDDEN", "You do not have permission to cancel this order.", 403);
  }

  await syncSimulatedOrderStatus(order.id);
  const refreshed = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });

  if (!CANCELLABLE_STATUSES.has(refreshed.status as OrderStatus)) {
    throw new AppError(
      "ORDER_NOT_CANCELLABLE",
      `Order ${refreshed.orderNumber} is already in status "${refreshed.status}" and can no longer be cancelled.`,
      409,
      { status: refreshed.status }
    );
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: order.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: reason.trim() || "Cancelled by user",
        autoSimEnabled: false
      }
    }),
    prisma.orderEvent.create({
      data: {
        orderId: order.id,
        status: "CANCELLED",
        message: `Cancelled by user: ${reason.trim() || "No reason provided"}`,
        actor: "user"
      }
    })
  ]);

  return trackOrder(user, order.id);
}

export async function advanceUserOrder(user: AuthenticatedUser, orderIdOrNumber: string) {
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: orderIdOrNumber }, { orderNumber: orderIdOrNumber }]
    },
    select: { id: true, userId: true }
  });

  if (!order) {
    throw new AppError("ORDER_NOT_FOUND", `Order "${orderIdOrNumber}" was not found.`, 404);
  }
  if (order.userId !== user.id) {
    throw new AppError("FORBIDDEN", "You do not have access to this order.", 403);
  }

  await advanceOrderStatusOnce(order.id, "simulator-manual");
  return trackOrder(user, order.id);
}

export async function updateUserProfile(
  user: AuthenticatedUser,
  patch: {
    name?: string;
    dietaryPreference?: DietaryPreference;
    allergens?: string[];
    defaultAddress?: string;
    defaultBudgetRupees?: number;
    lat?: number;
    lng?: number;
  }
) {
  const updated = await prisma.user.update({
    where: { id: user.id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.dietaryPreference !== undefined
        ? { dietaryPreference: patch.dietaryPreference }
        : {}),
      ...(patch.allergens !== undefined
        ? {
            allergensJson: JSON.stringify(
              Array.from(new Set(patch.allergens.map(normalizeAllergenToken)))
            )
          }
        : {}),
      ...(patch.defaultAddress !== undefined
        ? { defaultAddress: patch.defaultAddress.trim() }
        : {}),
      ...(typeof patch.defaultBudgetRupees === "number"
        ? { defaultBudgetPaise: Math.round(patch.defaultBudgetRupees * 100) }
        : {}),
      ...(typeof patch.lat === "number" ? { lat: patch.lat } : {}),
      ...(typeof patch.lng === "number" ? { lng: patch.lng } : {})
    }
  });

  return {
    id: updated.id,
    externalId: updated.externalId,
    name: updated.name,
    email: updated.email,
    dietaryPreference: updated.dietaryPreference as DietaryPreference,
    allergens: safeJsonParseStringArray(updated.allergensJson),
    defaultAddress: updated.defaultAddress,
    defaultBudgetRupees: updated.defaultBudgetPaise / 100,
    lat: updated.lat,
    lng: updated.lng
  };
}

export async function rateDelivery(user: AuthenticatedUser, orderId: string, rating: number, comment?: string) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || (comment?.length ?? 0) > 500) {
    throw new AppError("INVALID_DELIVERY_RATING", "Choose 1–5 stars and keep your note within 500 characters.", 400);
  }
  const updated = await prisma.order.updateMany({
    where: { id: orderId, userId: user.id, status: "DELIVERED" },
    data: {
      deliveryRating: rating,
      deliveryRatingComment: comment?.trim() || null,
      deliveryRatedAt: new Date()
    }
  });
  if (!updated.count) throw new AppError("ORDER_NOT_RATEABLE", "Only a delivered order can be rated.", 400);
  return trackOrder(user, orderId);
}
