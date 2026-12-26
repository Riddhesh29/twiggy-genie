import { NextResponse } from "next/server";
import { advanceUserOrder } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const order = await advanceUserOrder(user, (await params).id);
    return NextResponse.json(order);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

