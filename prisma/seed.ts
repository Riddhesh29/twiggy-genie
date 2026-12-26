import { PrismaClient } from "../src/generated/prisma-experience";
import { loadDatasetFromDisk } from "../src/lib/dataset/loader";

const prisma = new PrismaClient();

async function main() {
  const { resolvedPath, data } = loadDatasetFromDisk();
  console.log(
    `[seed] Loading dataset from ${resolvedPath} (source=${data.metadata?.source ?? "UNKNOWN"}, restaurants=${data.restaurants.length})`
  );

  // Upsert default demo user so the web UI can immediately load or mint a token.
  await prisma.user.upsert({
    where: { externalId: "demo-user" },
    update: {},
    create: {
      externalId: "demo-user",
      name: "Aarav (Demo User)",
      email: "demo@twiggy-genie.local",
      dietaryPreference: "ANY",
      allergensJson: JSON.stringify([]),
      defaultAddress: "100 Feet Road, Indiranagar, Bengaluru",
      lat: 12.9716,
      lng: 77.6101
    }
  });

  // Upsert restaurants and menu items idempotently.
  let itemCount = 0;
  for (const r of data.restaurants) {
    const restaurant = await prisma.restaurant.upsert({
      where: { slug: r.slug },
      update: {
        name: r.name,
        description: r.description,
        cuisinesJson: JSON.stringify(r.cuisines),
        isVegOnly: r.isVegOnly,
        rating: r.rating,
        ratingCount: r.ratingCount,
        priceLevel: r.priceLevel,
        avgPriceForTwoPaise: r.avgPriceForTwoPaise,
        prepTimeMinutes: r.prepTimeMinutes,
        isOpen: r.isOpen,
        opensAt: r.opensAt,
        closesAt: r.closesAt,
        lat: r.lat,
        lng: r.lng,
        neighborhood: r.neighborhood,
        city: r.city,
        imageUrl: r.imageUrl ?? null,
        deliveryFeeBasePaise: r.deliveryFeeBasePaise
      },
      create: {
        slug: r.slug,
        name: r.name,
        description: r.description,
        cuisinesJson: JSON.stringify(r.cuisines),
        isVegOnly: r.isVegOnly,
        rating: r.rating,
        ratingCount: r.ratingCount,
        priceLevel: r.priceLevel,
        avgPriceForTwoPaise: r.avgPriceForTwoPaise,
        prepTimeMinutes: r.prepTimeMinutes,
        isOpen: r.isOpen,
        opensAt: r.opensAt,
        closesAt: r.closesAt,
        lat: r.lat,
        lng: r.lng,
        neighborhood: r.neighborhood,
        city: r.city,
        imageUrl: r.imageUrl ?? null,
        deliveryFeeBasePaise: r.deliveryFeeBasePaise
      }
    });

    for (const item of r.menu) {
      const itemData = {
          externalSku: item.externalSku ?? null,
          description: item.description,
          category: item.category,
          pricePaise: item.pricePaise,
          isVeg: item.isVeg,
          isVegan: item.isVegan,
          isJainFriendly: item.isJainFriendly,
          isEggetarian: item.isEggetarian,
          allergensJson: JSON.stringify(item.allergens),
          spiceLevel: item.spiceLevel,
          prepTimeMinutes: item.prepTimeMinutes,
          isAvailable: item.isAvailable,
          isPopular: item.isPopular
      };
      if (item.externalSku) {
        await prisma.menuItem.upsert({
          where: { id: item.externalSku },
          update: {
            restaurantId: restaurant.id,
            name: item.name,
            ...itemData
          },
          create: {
            id: item.externalSku,
            restaurantId: restaurant.id,
            name: item.name,
            ...itemData
          }
        });
      } else {
        const existing = await prisma.menuItem.findFirst({
          where: { restaurantId: restaurant.id, name: item.name }
        });
        if (existing) {
          await prisma.menuItem.update({ where: { id: existing.id }, data: itemData });
        } else {
          await prisma.menuItem.create({
            data: {
          restaurantId: restaurant.id,
          name: item.name,
              ...itemData
            }
          });
        }
      }
      itemCount += 1;
    }
  }

  console.log(
    `[seed] Seeded ${data.restaurants.length} restaurants and ${itemCount} menu items.`
  );
}

main()
  .catch((err) => {
    console.error("[seed] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
