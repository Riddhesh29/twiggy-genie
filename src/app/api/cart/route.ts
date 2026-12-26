import { NextResponse } from "next/server";
import { clearCart, viewCart } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const cart = await viewCart(user);
    return NextResponse.json(cart);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const cart = await clearCart(user);
    return NextResponse.json(cart);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
