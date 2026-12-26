import { NextResponse } from "next/server";
import { NEARBY_RADIUS_KM } from "@/lib/nearby";
import { searchRestaurants } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function optionalNumber(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

export async function GET(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const { searchParams } = new URL(request.url);

    const vegParam = searchParams.get("veg");
    const includeClosedParam = searchParams.get("includeClosed");

    const data = await searchRestaurants(user, {
      query: searchParams.get("query") ?? searchParams.get("q") ?? undefined,
      cuisine: searchParams.get("cuisine") ?? undefined,
      veg: vegParam === "true" || vegParam === "1",
      minRating: optionalNumber(searchParams.get("minRating") ?? searchParams.get("rating")),
      maxPriceLevel: optionalNumber(searchParams.get("maxPriceLevel")),
      maxPriceForTwoRupees: optionalNumber(
        searchParams.get("maxPriceForTwoRupees") ?? searchParams.get("maxPrice")
      ),
      maxEtaMinutes: optionalNumber(
        searchParams.get("maxEtaMinutes") ?? searchParams.get("eta")
      ),
      includeClosed: includeClosedParam === "false" ? false : true,
      maxDistanceKm: searchParams.get("nearby") === "true" ? NEARBY_RADIUS_KM : undefined,
      lat: optionalNumber(searchParams.get("lat")),
      lng: optionalNumber(searchParams.get("lng"))
    });

    return NextResponse.json(data);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
