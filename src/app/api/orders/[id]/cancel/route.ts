import { NextResponse } from "next/server";
import { z } from "zod";
import { cancelOrder } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const cancelSchema = z.object({
  reason: z.string().max(250).optional()
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    let body: { reason?: string } = {};
    const text = await request.text();
    if (text.trim()) {
      body = cancelSchema.parse(JSON.parse(text));
    }
    const order = await cancelOrder(user, (await params).id, body.reason);
    return NextResponse.json(order);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

