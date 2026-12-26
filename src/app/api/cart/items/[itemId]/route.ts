import { NextResponse } from "next/server";
import { z } from "zod";
import { updateCartItemQuantity } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const updateSchema = z.object({
  quantity: z.number().int().min(0).max(20)
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = updateSchema.parse(await request.json());
    const cart = await updateCartItemQuantity(user, (await params).itemId, body.quantity);
    return NextResponse.json(cart);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ itemId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const cart = await updateCartItemQuantity(user, (await params).itemId, 0);
    return NextResponse.json(cart);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

