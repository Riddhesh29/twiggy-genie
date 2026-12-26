import { prisma } from "@/lib/prisma";
import { type AuthenticatedUser, safeJsonParseStringArray } from "@/lib/security/auth";
import { AppError } from "@/lib/security/errors";
import { checkItemConstraints } from "./constraints";
import { viewCart, trackOrder } from "./service";

export async function getExperience(user: AuthenticatedUser) {
  const [addresses, deliveries] = await Promise.all([
    prisma.savedAddress.findMany({where:{userId:user.id},orderBy:{createdAt:"asc"}}),
    prisma.order.count({where:{userId:user.id,status:"DELIVERED"}})
  ]);
  return {addresses, deliveries, points:deliveries * 10};
}
export async function saveAddress(user: AuthenticatedUser, label: string, address: string) {
  if (!label.trim() || !address.trim()) throw new AppError("INVALID_ADDRESS","Enter a label and address.",400);
  await prisma.savedAddress.create({data:{userId:user.id,label:label.trim(),address:address.trim()}});
  return getExperience(user);
}
export async function removeAddress(user: AuthenticatedUser, id: string) {
  await prisma.savedAddress.deleteMany({where:{id,userId:user.id}});
  return getExperience(user);
}
export async function updateNote(user: AuthenticatedUser, id: string, notes: string) {
  const result = await prisma.cartItem.updateMany({where:{id,cart:{userId:user.id}},data:{notes:notes.trim() || null}});
  if (!result.count) throw new AppError("CART_ITEM_NOT_FOUND","Cart item not found.",404);
  return viewCart(user);
}
export async function reviewRestaurant(user: AuthenticatedUser, id: string, rating: number, review: string) {
  const result = await prisma.order.updateMany({where:{id,userId:user.id,status:"DELIVERED"},data:{
    restaurantRating:rating,restaurantReview:review.trim() || null,reviewedAt:new Date()
  }});
  if (!result.count) throw new AppError("ORDER_NOT_RATEABLE","Only delivered orders can be reviewed.",400);
  return trackOrder(user,id);
}
export async function restaurantReviews(restaurantId: string) {
  const [rows,summary] = await Promise.all([
    prisma.order.findMany({where:{restaurantId,restaurantRating:{not:null},status:"DELIVERED"},select:{restaurantRating:true,restaurantReview:true,reviewedAt:true},orderBy:{reviewedAt:"desc"},take:10}),
    prisma.order.aggregate({where:{restaurantId,restaurantRating:{not:null},status:"DELIVERED"},_avg:{restaurantRating:true},_count:{_all:true}})
  ]);
  return {reviews:rows,averageRating:summary._avg.restaurantRating,count:summary._count._all};
}export async function reorder(user: AuthenticatedUser, id: string, replace: boolean) {
  const order = await prisma.order.findFirst({where:{id,userId:user.id,status:"DELIVERED"},include:{items:{include:{menuItem:{include:{restaurant:true}}}}}});
  if (!order || !order.items.length) throw new AppError("ORDER_NOT_FOUND","Delivered order not found.",404);
  const existing = await prisma.cart.findUnique({where:{userId:user.id},include:{items:true}});
  if (existing?.items.length && !replace) throw new AppError("CART_REPLACE_REQUIRED","Your cart already has items. Confirm replacement to reorder.",409);
  for (const item of order.items) {
    const m = item.menuItem;
    const check = checkItemConstraints({name:m.name,isVeg:m.isVeg,isVegan:m.isVegan,isJainFriendly:m.isJainFriendly,isEggetarian:m.isEggetarian,allergens:safeJsonParseStringArray(m.allergensJson)}, {dietaryPreference:user.dietaryPreference,allergens:user.allergens});
    if (!m.isAvailable || !m.restaurant.isOpen || !check.allowed) throw new AppError("REORDER_UNAVAILABLE",`Cannot reorder ${m.name} with current availability or dietary preferences.`,409);
  }
  await prisma.$transaction(async tx => {
    const cart = await tx.cart.upsert({where:{userId:user.id},create:{userId:user.id,restaurantId:order.restaurantId},update:{restaurantId:order.restaurantId}});
    await tx.cartItem.deleteMany({where:{cartId:cart.id}});
    await tx.cartItem.createMany({data:order.items.map(i=>({cartId:cart.id,menuItemId:i.menuItemId,quantity:i.quantity,notes:i.notes}))});
  });
  return viewCart(user);
}
