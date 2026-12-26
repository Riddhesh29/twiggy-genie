import { NextResponse } from "next/server";
import { z } from "zod";
import { listOrders, placeOrder } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const placeOrderSchema = z.object({
  confirmationId: z.string().min(1),
  highValueConfirmed: z.boolean().optional(),
  autoSimEnabled: z.boolean().optional()
});

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const orders = await listOrders(user);
    return NextResponse.json({ orders });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = placeOrderSchema.parse(await request.json());
    const order = await placeOrder(user, body);
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
