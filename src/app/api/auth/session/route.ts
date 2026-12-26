import { NextResponse } from "next/server";
import { getOptionalCustomerSessionUser } from "@/lib/security/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Returns the active cookie-authenticated customer session without falling
 * back to any default/demo account.
 */
export async function GET(request: Request) {
  const user = await getOptionalCustomerSessionUser(request);
  if (!user) {
    return NextResponse.json({
      authenticated: false,
      user: null
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: user.id,
      externalId: user.externalId,
      name: user.name,
      email: user.email,
      authType: user.authType,
      dietaryPreference: user.dietaryPreference,
      allergens: user.allergens,
      defaultAddress: user.defaultAddress,
      defaultBudgetRupees: user.defaultBudgetPaise / 100,
      lat: user.lat,
      lng: user.lng
    }
  });
}
