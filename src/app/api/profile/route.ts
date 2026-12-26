import { NextResponse } from "next/server";
import { z } from "zod";
import { DIETARY_PREFERENCES } from "@/lib/config";
import { updateUserProfile } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const profilePatchSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  dietaryPreference: z.enum(DIETARY_PREFERENCES).optional(),
  allergens: z.array(z.string().min(1).max(50)).max(25).optional(),
  defaultAddress: z.string().min(1).max(300).optional(),
  defaultBudgetRupees: z.number().int().min(100).max(100000).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional()
});

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    return NextResponse.json({
      user: {
        id: user.id,
        externalId: user.externalId,
        name: user.name,
        email: user.email,
        dietaryPreference: user.dietaryPreference,
        allergens: user.allergens,
        defaultAddress: user.defaultAddress,
        defaultBudgetRupees: user.defaultBudgetPaise / 100,
        lat: user.lat,
        lng: user.lng
      }
    });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = profilePatchSchema.parse(await request.json());
    const updated = await updateUserProfile(user, body);
    return NextResponse.json({ user: updated });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
