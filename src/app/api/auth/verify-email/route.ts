import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeEmailVerificationToken } from "@/lib/security/email-verification";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const verifySchema = z.object({
  token: z.string().min(1, "Verification token is required.").max(512),
  sig: z.string().max(256).optional().nullable()
});

/**
 * Single-use, expiring verification endpoint (POST so email prefetchers/scanners
 * issuing bare GET requests do not accidentally consume the token).
 */
export async function POST(request: Request) {
  try {
    const body = verifySchema.parse(await request.json());
    const result = await consumeEmailVerificationToken(body.token, body.sig ?? null);
    return NextResponse.json({
      verified: true,
      email: result.email,
      message: "Your email address is verified. You can now sign in to your account."
    });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
