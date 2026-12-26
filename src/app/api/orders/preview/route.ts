import { NextResponse } from "next/server";
import { z } from "zod";
import { previewOrder } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const previewSchema = z.object({
  deliveryAddress: z.string().min(1).max(300).optional(),
  scheduledFor: z.string().optional(),
  paymentMethod: z.enum(["CASH", "UPI_DEMO", "CARD_DEMO"]).optional(),
  promoCode: z.string().max(30).optional()
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    let body: z.infer<typeof previewSchema> = {};
    const text = await request.text();
    if (text.trim()) {
      body = previewSchema.parse(JSON.parse(text));
    }
    const preview = await previewOrder(user, body);
    return NextResponse.json(preview);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
