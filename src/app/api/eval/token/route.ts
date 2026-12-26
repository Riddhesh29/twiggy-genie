import { NextResponse } from "next/server";
import { z } from "zod";
import { DIETARY_PREFERENCES } from "@/lib/config";
import {
  mintEvalBearerToken,
  verifyEvalBootstrapKey
} from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const evalTokenRequestSchema = z.object({
  // Round 2 contract aliases. Keep the app's original fields below so the
  // local UI and existing evaluation harness remain compatible.
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  city: z.string().min(1).max(80).optional(),
  budget: z.number().positive().max(100000).optional(),
  userId: z.string().min(1).max(120).optional(),
  externalUserId: z.string().min(1).max(120).optional(),
  name: z.string().min(1).max(120).optional(),
  email: z.string().email().optional(),
  dietaryPreference: z.enum(DIETARY_PREFERENCES).optional(),
  defaultBudgetRupees: z.number().positive().max(100000).optional(),
  allergens: z.array(z.string().min(1).max(50)).max(25).optional(),
  defaultAddress: z.string().min(1).max(300).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  label: z.string().min(1).max(60).optional(),
  ttlSeconds: z.number().int().min(60).max(60 * 60 * 24 * 30).optional()
});

const cityCenters: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  pune: { lat: 18.5204, lng: 73.8567 },
  chennai: { lat: 13.0827, lng: 80.2707 }
};

const contractDietMap = {
  veg: "VEG",
  jain: "JAIN",
  eggetarian: "EGGETARIAN",
  nonveg: "NON_VEG"
} as const;

/**
 * Exact contract: POST /api/eval/token
 * Mints an isolated per-user Bearer token backed by a SHA-256 hash in PostgreSQL.
 */
export async function POST(request: Request) {
  try {
    verifyEvalBootstrapKey(request);

    let rawBody: unknown = {};
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      const text = await request.text();
      if (text.trim()) {
        rawBody = JSON.parse(text);
      }
    }

    const parsed = evalTokenRequestSchema.parse(rawBody);
    const cityCenter = parsed.city ? cityCenters[parsed.city.trim().toLowerCase()] : undefined;
    const externalUserId =
      parsed.externalUserId ??
      parsed.userId ??
      parsed.email ??
      `eval-${crypto.randomUUID().slice(0, 12)}`;

    const issued = await mintEvalBearerToken({
      externalUserId,
      name: parsed.name,
      email: parsed.email,
      dietaryPreference:
        (parsed.diet ? contractDietMap[parsed.diet] : undefined) ?? parsed.dietaryPreference,
      allergens: parsed.allergens,
      defaultBudgetRupees: parsed.budget ?? parsed.defaultBudgetRupees,
      defaultAddress: parsed.defaultAddress ?? parsed.city,
      lat: parsed.lat ?? cityCenter?.lat,
      lng: parsed.lng ?? cityCenter?.lng,
      label: parsed.label ?? "eval",
      ttlSeconds: parsed.ttlSeconds
    });

    return NextResponse.json(issued, { status: 201 });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
