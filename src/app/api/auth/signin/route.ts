import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  buildSessionSetCookieHeader,
  createCustomerSession,
  normalizeEmail,
  toPublicUserDTO
} from "@/lib/security/auth";
import { isSmtpConfigured } from "@/lib/security/email";
import { APP_CONFIG } from "@/lib/config";
import { AppError, errorToJsonResponse } from "@/lib/security/errors";
import { verifyPassword } from "@/lib/security/password";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const signinSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password.").max(128)
});

export async function POST(request: Request) {
  try {
    const body = signinSchema.parse(await request.json());
    const email = normalizeEmail(body.email);

    const user = await prisma.user.findUnique({ where: { email } });

    // Accounts without a stored passwordHash (including pre-existing demo/eval
    // rows) cannot authenticate with email/password. Generic message avoids
    // account enumeration.
    const valid = user ? await verifyPassword(body.password, user.passwordHash) : false;
    if (!user || !valid) {
      throw new AppError("INVALID_CREDENTIALS", "Invalid email or password.", 401);
    }

    // Block customer sign-in strictly until email is verified.
    if (APP_CONFIG.emailVerification.required && user.authType === "customer" && !user.emailVerifiedAt) {
      throw new AppError(
        "EMAIL_NOT_VERIFIED",
        isSmtpConfigured()
          ? "Please verify your email address before signing in. You can request a new verification link below."
          : "Your email is not verified yet, and email delivery (SMTP) is not configured in this environment to send verification links.",
        403,
        {
          email: user.email,
          emailDeliveryConfigured: isSmtpConfigured()
        }
      );
    }

    const session = await createCustomerSession(user.id);
    const response = NextResponse.json({
      authenticated: true,
      user: toPublicUserDTO(user),
      expiresAt: session.expiresAt.toISOString()
    });
    response.headers.set(
      "Set-Cookie",
      buildSessionSetCookieHeader(request, session.rawToken, session.ttlSeconds)
    );
    return response;
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
