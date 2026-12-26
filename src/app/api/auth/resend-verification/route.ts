import { NextResponse } from "next/server";
import { z } from "zod";
import { APP_CONFIG } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/security/auth";
import { isSmtpConfigured } from "@/lib/security/email";
import { issueAndSendEmailVerification } from "@/lib/security/email-verification";
import { AppError, errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const resendSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(160)
});

export async function POST(request: Request) {
  try {
    const body = resendSchema.parse(await request.json());
    const email = normalizeEmail(body.email);

    const smtpConfigured = isSmtpConfigured();
    const cooldownSeconds = APP_CONFIG.emailVerification.resendCooldownSeconds;

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        authType: true,
        emailVerifiedAt: true
      }
    });

    // Preserve neutral messaging when SMTP is configured to reduce enumeration;
    // when SMTP is NOT configured, report unavailability explicitly (no fake sent state).
    if (!user || user.authType !== "customer" || user.emailVerifiedAt) {
      if (!smtpConfigured) {
        return NextResponse.json({
          emailDeliveryConfigured: false,
          verificationEmailSent: false,
          cooldownSeconds,
          message:
            "Email delivery is not configured in this environment (SMTP_HOST and SMTP_FROM are required). No verification email was sent."
        });
      }

      return NextResponse.json({
        emailDeliveryConfigured: true,
        verificationEmailSent: false,
        cooldownSeconds,
        message:
          "If an unverified account exists for that email, a fresh verification link has been sent."
      });
    }

    const result = await issueAndSendEmailVerification({
      userId: user.id,
      email: user.email ?? email,
      name: user.name,
      enforceThrottle: true
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof AppError && error.code === "RATE_LIMITED") {
      const retryAfter = Number(error.details?.retryAfterSeconds ?? 60);
      return NextResponse.json(
        {
          error: {
            code: error.code,
            message: error.message,
            details: error.details ?? null
          }
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(retryAfter)
          }
        }
      );
    }
    return errorToJsonResponse(error);
  }
}
