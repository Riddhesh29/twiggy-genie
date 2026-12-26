import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { buildSessionSetCookieHeader, createCustomerSession, normalizeEmail, toPublicUserDTO } from "@/lib/security/auth";
import { issueAndSendEmailVerification } from "@/lib/security/email-verification";
import { AppError, errorToJsonResponse } from "@/lib/security/errors";
import { hashPassword } from "@/lib/security/password";
import { APP_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Display name must be at least 2 characters.")
    .max(80, "Display name must be at most 80 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160, "Email address is too long."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters."),
  dietaryPreference: z.enum(["ANY", "NON_VEG", "VEG", "VEGAN", "JAIN", "EGGETARIAN"]).default("ANY"),
  allergens: z.array(z.string().min(1).max(50)).max(25).default([]),
  defaultBudgetRupees: z.number().int().min(100).max(100000).default(500)
});

/**
 * Persists customer accounts in PostgreSQL. Email verification can be disabled
 * for local work through CUSTOMER_EMAIL_VERIFICATION_REQUIRED=false.
 */
export async function POST(request: Request) {
  try {
    const body = signupSchema.parse(await request.json());
    const email = normalizeEmail(body.email);

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true }
    });
    if (existing) {
      throw new AppError(
        "EMAIL_ALREADY_IN_USE",
        "An account with this email already exists. Please sign in or resend verification.",
        409
      );
    }

    const passwordHash = await hashPassword(body.password);
    const externalId = `cust_${crypto.randomBytes(10).toString("base64url")}`;

    const user = await prisma.user.create({
      data: {
        externalId,
        email,
        passwordHash,
        authType: "customer",
        emailVerifiedAt: APP_CONFIG.emailVerification.required ? null : new Date(),
        name: body.name,
        dietaryPreference: body.dietaryPreference,
        defaultBudgetPaise: body.defaultBudgetRupees * 100,
        allergensJson: JSON.stringify([...new Set(body.allergens.map((allergen) => allergen.trim().toLowerCase()))]),
        defaultAddress: "Indiranagar 100 Feet Rd, Bengaluru",
        lat: 12.9716,
        lng: 77.6101
      }
    });

    if (!APP_CONFIG.emailVerification.required) {
      const session = await createCustomerSession(user.id);
      const response = NextResponse.json({
        authenticated: true,
        verificationRequired: false,
        user: toPublicUserDTO(user),
        expiresAt: session.expiresAt.toISOString(),
        message: "Account created and signed in. Your account data is saved in PostgreSQL."
      }, { status: 201 });
      response.headers.set("Set-Cookie", buildSessionSetCookieHeader(request, session.rawToken, session.ttlSeconds));
      return response;
    }

    const dispatch = await issueAndSendEmailVerification({ userId: user.id, email, name: user.name, enforceThrottle: false });

    return NextResponse.json(
      {
        authenticated: false,
        verificationRequired: true,
        email,
        emailDeliveryConfigured: dispatch.emailDeliveryConfigured,
        verificationEmailSent: dispatch.verificationEmailSent,
        cooldownSeconds: dispatch.cooldownSeconds,
        message: dispatch.message
      },
      { status: 201 }
    );
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
