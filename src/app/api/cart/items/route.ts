import { NextResponse } from "next/server";
import { z } from "zod";
import { addToCart } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const addToCartSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(20).default(1),
  notes: z.string().max(250).optional(),
  replaceCart: z.boolean().optional()
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = addToCartSchema.parse(await request.json());
    const cart = await addToCart(user, body);
    return NextResponse.json(cart, { status: 201 });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
