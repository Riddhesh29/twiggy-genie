import { NextResponse } from "next/server";
import { z } from "zod";
import { rateDelivery } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const runtime = "nodejs";

const ratingSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional()
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = ratingSchema.parse(await request.json());
    return NextResponse.json(await rateDelivery(user, (await params).id, body.rating, body.comment));
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
