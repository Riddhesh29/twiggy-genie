import crypto from "node:crypto";
import { APP_CONFIG } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { AppError } from "./errors";
import { isSmtpConfigured, sendVerificationEmail } from "./email";

export function generateVerificationToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashVerificationToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function signVerificationToken(rawToken: string): string | null {
  const secret = APP_CONFIG.emailVerification.signingSecret;
  if (!secret) return null;
  return crypto.createHmac("sha256", secret).update(rawToken).digest("base64url");
}

export function verifyVerificationSignature(
  rawToken: string,
  signature: string | null | undefined
): boolean {
  const secret = APP_CONFIG.emailVerification.signingSecret;
  if (!secret) return true; // Rely strictly on 256-bit CSPRNG token hash in DB when unset
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawToken).digest("base64url");
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function buildVerificationUrl(rawToken: string, signature: string | null): string {
  const baseUrl = APP_CONFIG.appBaseUrl.replace(/\/$/, "");
  const params = new URLSearchParams({ token: rawToken });
  if (signature) params.set("sig", signature);
  return `${baseUrl}/verify-email?${params.toString()}`;
}

export interface VerificationDispatchResult {
  emailDeliveryConfigured: boolean;
  verificationEmailSent: boolean;
  message: string;
  cooldownSeconds: number;
}

/**
 * Checks per-account resend throttling (cooldown + rolling 1-hour cap),
 * creates a single-use hashed expiring verification token, and attempts SMTP
 * delivery without ever returning or logging the raw token.
 */
export async function issueAndSendEmailVerification(params: {
  userId: string;
  email: string;
  name: string;
  enforceThrottle: boolean;
}): Promise<VerificationDispatchResult> {
  const cooldownSec = APP_CONFIG.emailVerification.resendCooldownSeconds;
  const maxPerHour = APP_CONFIG.emailVerification.maxPerHour;
  const ttlSec = APP_CONFIG.emailVerification.tokenTtlSeconds;

  if (params.enforceThrottle) {
    const recentTokens = await prisma.emailVerificationToken.findMany({
      where: {
        userId: params.userId,
        createdAt: { gte: new Date(Date.now() - 60 * 60 * 1000) }
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true }
    });

    if (recentTokens.length > 0) {
      const elapsedSec = Math.floor((Date.now() - recentTokens[0].createdAt.getTime()) / 1000);
      if (elapsedSec < cooldownSec) {
        const retryAfterSeconds = Math.max(1, cooldownSec - elapsedSec);
        throw new AppError(
          "RATE_LIMITED",
          `Please wait ${retryAfterSeconds} seconds before requesting another verification email.`,
          429,
          { retryAfterSeconds }
        );
      }
    }

    if (recentTokens.length >= maxPerHour) {
      const oldest = recentTokens[recentTokens.length - 1];
      const retryAfterSeconds = Math.max(
        60,
        Math.ceil((oldest.createdAt.getTime() + 60 * 60 * 1000 - Date.now()) / 1000)
      );
      throw new AppError(
        "RATE_LIMITED",
        "Too many verification requests this hour. Please try again later.",
        429,
        { retryAfterSeconds }
      );
    }
  }

  const rawToken = generateVerificationToken();
  const tokenHash = hashVerificationToken(rawToken);
  const signature = signVerificationToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlSec * 1000);
  const now = new Date();

  await prisma.$transaction([
    // Invalidate any prior unconsumed tokens for this user
    prisma.emailVerificationToken.updateMany({
      where: { userId: params.userId, consumedAt: null },
      data: { consumedAt: now }
    }),
    prisma.emailVerificationToken.create({
      data: {
        userId: params.userId,
        tokenHash,
        expiresAt
      }
    })
  ]);

  if (!isSmtpConfigured()) {
    return {
      emailDeliveryConfigured: false,
      verificationEmailSent: false,
      cooldownSeconds: cooldownSec,
      message:
        "Email delivery is not configured in this environment (SMTP_HOST and SMTP_FROM are required). No verification email was sent, and your account remains unverified until SMTP is configured."
    };
  }

  const verificationUrl = buildVerificationUrl(rawToken, signature);
  const expiresHours = Math.max(1, Math.round(ttlSec / 3600));

  try {
    await sendVerificationEmail({
      to: params.email,
      name: params.name,
      verificationUrl,
      expiresHours
    });
    return {
      emailDeliveryConfigured: true,
      verificationEmailSent: true,
      cooldownSeconds: cooldownSec,
      message: `Verification link sent to ${params.email}. Please verify your email before signing in.`
    };
  } catch (err) {
    console.error(
      "[email] Verification email delivery failed:",
      err instanceof Error ? err.message : "SMTP error"
    );
    return {
      emailDeliveryConfigured: true,
      verificationEmailSent: false,
      cooldownSeconds: cooldownSec,
      message:
        "Your account was created, but we could not send the verification email through SMTP. Please try resending in a minute."
    };
  }
}

/**
 * Atomically verifies and consumes a single-use, expiring verification token.
 */
export async function consumeEmailVerificationToken(
  rawToken: string,
  signature?: string | null
): Promise<{ verified: true; email: string | null }> {
  const cleaned = rawToken.trim();
  if (!cleaned) {
    throw new AppError("INVALID_VERIFICATION_TOKEN", "Verification token is missing.", 400);
  }

  if (!verifyVerificationSignature(cleaned, signature)) {
    throw new AppError(
      "INVALID_VERIFICATION_TOKEN",
      "Verification link signature is invalid.",
      400
    );
  }

  const tokenHash = hashVerificationToken(cleaned);
  const record = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash },
    include: { user: true }
  });

  if (!record) {
    throw new AppError(
      "INVALID_VERIFICATION_TOKEN",
      "This verification link is invalid. Please request a new one.",
      400
    );
  }

  if (record.consumedAt) {
    throw new AppError(
      "TOKEN_ALREADY_USED",
      "This verification link has already been used. Please sign in or request a new link.",
      409
    );
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError(
      "TOKEN_EXPIRED",
      "This verification link has expired. Please request a new verification email.",
      410
    );
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationToken.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: now }
    });
    if (consumed.count === 0) {
      throw new AppError(
        "TOKEN_ALREADY_USED",
        "This verification link has already been used.",
        409
      );
    }

    await tx.emailVerificationToken.updateMany({
      where: { userId: record.userId, consumedAt: null },
      data: { consumedAt: now }
    });

    await tx.user.update({
      where: { id: record.userId },
      data: {
        emailVerifiedAt: record.user.emailVerifiedAt ?? now
      }
    });
  });

  return { verified: true, email: record.user.email };
}
