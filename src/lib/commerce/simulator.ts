import { APP_CONFIG, type OrderStatus } from "@/lib/config";
import { prisma } from "@/lib/prisma";

export const LIFECYCLE_FLOW: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED"
];

export const STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  PLACED: "Order received by Twiggy Genie and sent to the kitchen.",
  ACCEPTED: "Restaurant accepted the order and queued preparation.",
  PREPARING: "Kitchen is freshly preparing your dishes.",
  OUT_FOR_DELIVERY: "Delivery partner picked up your order and is on the way.",
  DELIVERED: "Order delivered. Enjoy your meal!",
  CANCELLED: "Order was cancelled before preparation started."
};

export const STATUS_PROGRESS_PCT: Record<OrderStatus, number> = {
  PLACED: 15,
  ACCEPTED: 35,
  PREPARING: 65,
  OUT_FOR_DELIVERY: 88,
  DELIVERED: 100,
  CANCELLED: 0
};

export function getNextLifecycleStatus(current: string): OrderStatus | null {
  if (current === "CANCELLED" || current === "DELIVERED") return null;
  const idx = LIFECYCLE_FLOW.indexOf(current as OrderStatus);
  if (idx === -1 || idx >= LIFECYCLE_FLOW.length - 1) return null;
  return LIFECYCLE_FLOW[idx + 1];
}

/**
 * Deterministic time-based order simulator.
 * Advances active auto-simulated orders when elapsed time crosses step thresholds.
 */
export async function syncSimulatedOrderStatus(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      status: true,
      placedAt: true,
      scheduledFor: true,
      etaMinutes: true,
      autoSimEnabled: true,
      deliveredAt: true
    }
  });

  if (
    !order ||
    !order.autoSimEnabled ||
    order.status === "CANCELLED" ||
    order.status === "DELIVERED"
  ) {
    return;
  }

  const start = order.scheduledFor ? order.scheduledFor.getTime() - order.etaMinutes * 60000 : order.placedAt.getTime();
  if (Date.now() < start) return;
  const elapsedSeconds = (Date.now() - start) / 1000;
  const stepSeconds = APP_CONFIG.orderSimStepSeconds;
  const targetIndex = Math.min(
    LIFECYCLE_FLOW.length - 1,
    order.scheduledFor
      ? Math.floor((elapsedSeconds / (order.etaMinutes * 60)) * (LIFECYCLE_FLOW.length - 1))
      : Math.floor(elapsedSeconds / stepSeconds)
  );
  const currentIndex = LIFECYCLE_FLOW.indexOf(order.status as OrderStatus);

  if (currentIndex === -1 || targetIndex <= currentIndex) {
    return;
  }

  const stepsToAdd = LIFECYCLE_FLOW.slice(currentIndex + 1, targetIndex + 1);
  const finalStatus = stepsToAdd[stepsToAdd.length - 1];

  await prisma.$transaction(async (tx) => {
    // Multiple list/stream requests can observe the same status concurrently.
    // Claim the transition with a compare-and-set so only one request writes its events.
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: order.status, autoSimEnabled: true },
      data: {
        status: finalStatus,
        ...(finalStatus === "DELIVERED" ? { deliveredAt: new Date() } : {})
      }
    });
    if (claimed.count === 0) return;

    for (const status of stepsToAdd) {
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status,
          message: STATUS_DESCRIPTIONS[status],
          actor: "simulator"
        }
      });
    }
  });
}

/**
 * Manually advance an order by exactly one lifecycle state (useful for UI demo/eval).
 */
export async function advanceOrderStatusOnce(orderId: string, actor = "simulator") {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return null;

  if (order.scheduledFor && Date.now() < order.scheduledFor.getTime() - order.etaMinutes * 60000) return order;
  const next = getNextLifecycleStatus(order.status);
  if (!next) return order;

  return prisma.$transaction(async (tx) => {
    // A manual advance may race with the automatic simulator or another tab.
    const claimed = await tx.order.updateMany({
      where: { id: orderId, status: order.status },
      data: {
        status: next,
        ...(next === "DELIVERED" ? { deliveredAt: new Date() } : {})
      }
    });
    if (claimed.count === 0) {
      return tx.order.findUnique({ where: { id: orderId } });
    }

    await tx.orderEvent.create({
      data: {
        orderId,
        status: next,
        message: STATUS_DESCRIPTIONS[next],
        actor
      }
    });

    return tx.order.findUnique({ where: { id: orderId } });
  });
}
