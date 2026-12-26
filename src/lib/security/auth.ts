import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { APP_CONFIG, DIETARY_PREFERENCES, type DietaryPreference } from "@/lib/config";
import { normalizeAllergenToken } from "@/lib/dataset/loader";
import { AppError } from "./errors";

export const SESSION_COOKIE_NAME = APP_CONFIG.sessionCookieName;

export interface AuthenticatedUser {
  id: string;
  externalId: string;
  email: string | null;
  name: string;
  authType: "eval" | "customer";
  emailVerifiedAt: string | null;
  dietaryPreference: DietaryPreference;
  allergens: string[];
  defaultAddress: string;
  defaultBudgetPaise: number;
  lat: number;
  lng: number;
  tokenId: string;
  tokenLabel: string;
}

export interface PublicUserDTO {
  id: string;
  externalId: string;
  name: string;
  email: string | null;
  authType: "eval" | "customer";
  emailVerifiedAt: string | null;
  dietaryPreference: DietaryPreference;
  allergens: string[];
  defaultAddress: string;
  defaultBudgetRupees: number;
  lat: number;
  lng: number;
}

export function hashBearerToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateOpaqueToken(): string {
  return `tg_${crypto.randomBytes(24).toString("base64url")}`;
}

export function generateSessionToken(): string {
  return `tgs_${crypto.randomBytes(32).toString("base64url")}`;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function safeJsonParseStringArray(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === "string")
      .map((x) => x.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function parseDietaryPreference(raw: string | null | undefined): DietaryPreference {
  const upper = (raw ?? "ANY").toUpperCase();
  return (DIETARY_PREFERENCES as readonly string[]).includes(upper)
    ? (upper as DietaryPreference)
    : "ANY";
}

export function parseAuthType(raw: string | null | undefined): "eval" | "customer" {
  return raw === "customer" ? "customer" : "eval";
}

export function toPublicUserDTO(user: {
  id: string;
  externalId: string;
  name: string;
  email: string | null;
  authType: string;
  emailVerifiedAt: Date | null;
  dietaryPreference: string;
  allergensJson: string;
  defaultAddress: string;
  defaultBudgetPaise: number;
  lat: number;
  lng: number;
}): PublicUserDTO {
  return {
    id: user.id,
    externalId: user.externalId,
    name: user.name,
    email: user.email,
    authType: parseAuthType(user.authType),
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
    dietaryPreference: parseDietaryPreference(user.dietaryPreference),
    allergens: safeJsonParseStringArray(user.allergensJson).map(normalizeAllergenToken),
    defaultAddress: user.defaultAddress,
    defaultBudgetRupees: user.defaultBudgetPaise / 100,
    lat: user.lat,
    lng: user.lng
  };
}

export function extractBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? request.headers.get("Authorization");
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1].trim();
  return token.length > 0 ? token : null;
}

export function extractSessionCookie(request: Request): string | null {
  const cookieHeader = request.headers.get("cookie") ?? request.headers.get("Cookie");
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const idx = segment.indexOf("=");
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      const val = segment.slice(idx + 1).trim();
      return val ? decodeURIComponent(val) : null;
    }
  }
  return null;
}

function shouldUseSecureCookie(request: Request): boolean {
  if (process.env.FORCE_SECURE_COOKIES === "true") return true;
  if (process.env.FORCE_SECURE_COOKIES === "false") return false;
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  return request.url.startsWith("https://");
}

export function buildSessionSetCookieHeader(
  request: Request,
  rawToken: string,
  maxAgeSeconds: number
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`
  ];
  if (shouldUseSecureCookie(request)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(request: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0"
  ];
  if (shouldUseSecureCookie(request)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export async function createCustomerSession(userId: string) {
  const ttlSeconds = APP_CONFIG.sessionTtlSeconds;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  const rawToken = generateSessionToken();
  const tokenHash = hashBearerToken(rawToken);

  await prisma.authToken.create({
    data: {
      tokenHash,
      userId,
      label: "customer-session",
      expiresAt
    }
  });

  return { rawToken, expiresAt, ttlSeconds };
}

export async function revokeSessionToken(rawToken: string | null): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashBearerToken(rawToken);
  await prisma.authToken
    .updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() }
    })
    .catch(() => {});
}

export async function authenticateBearerToken(rawToken: string | null): Promise<AuthenticatedUser> {
  if (!rawToken) {
    throw new AppError(
      "UNAUTHORIZED",
      "Authentication required. Please sign in or provide a valid Bearer token.",
      401
    );
  }

  const tokenHash = hashBearerToken(rawToken);
  const record = await prisma.authToken.findUnique({
    where: { tokenHash },
    include: { user: true }
  });

  if (!record || record.revokedAt) {
    throw new AppError("UNAUTHORIZED", "Invalid or revoked session token.", 401);
  }

  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError("TOKEN_EXPIRED", "Your session has expired. Please sign in again.", 401);
  }

  // Hard security gate: block ALL authenticated APIs for unverified customer accounts
  if (APP_CONFIG.emailVerification.required && record.user.authType === "customer" && !record.user.emailVerifiedAt) {
    throw new AppError(
      "EMAIL_NOT_VERIFIED",
      "Please verify your email address before accessing your account or orders.",
      403
    );
  }

  // Best-effort touch lastUsedAt without delaying the critical path
  void prisma.authToken
    .update({
      where: { id: record.id },
      data: { lastUsedAt: new Date() }
    })
    .catch(() => {});

  return {
    id: record.user.id,
    externalId: record.user.externalId,
    email: record.user.email,
    name: record.user.name,
    authType: parseAuthType(record.user.authType),
    emailVerifiedAt: record.user.emailVerifiedAt
      ? record.user.emailVerifiedAt.toISOString()
      : null,
    dietaryPreference: parseDietaryPreference(record.user.dietaryPreference),
    allergens: safeJsonParseStringArray(record.user.allergensJson).map(normalizeAllergenToken),
    defaultAddress: record.user.defaultAddress,
    defaultBudgetPaise: record.user.defaultBudgetPaise,
    lat: record.user.lat,
    lng: record.user.lng,
    tokenId: record.id,
    tokenLabel: record.label
  };
}

/**
 * Sole source of server-side identity for all protected endpoints.
 * Checks Authorization Bearer token (MCP/eval compatibility) first, then the
 * HttpOnly server-managed customer session cookie. Never trusts client userId
 * and never falls back to demo-user.
 */
export async function requireAuthenticatedUser(request: Request): Promise<AuthenticatedUser> {
  const bearer = extractBearerToken(request);
  if (bearer) {
    return authenticateBearerToken(bearer);
  }
  const sessionCookie = extractSessionCookie(request);
  if (sessionCookie) {
    return authenticateBearerToken(sessionCookie);
  }
  throw new AppError(
    "UNAUTHORIZED",
    "Authentication required. Please sign in to continue.",
    401
  );
}

/**
 * Strictly checks the HttpOnly customer session cookie without throwing.
 * Used by GET /api/auth/session.
 */
export async function getOptionalCustomerSessionUser(
  request: Request
): Promise<AuthenticatedUser | null> {
  const sessionCookie = extractSessionCookie(request);
  if (!sessionCookie) return null;
  try {
    return await authenticateBearerToken(sessionCookie);
  } catch {
    return null;
  }
}

export interface MintTokenInput {
  externalUserId: string;
  name?: string;
  email?: string;
  dietaryPreference?: DietaryPreference;
  allergens?: string[];
  defaultBudgetRupees?: number;
  defaultAddress?: string;
  lat?: number;
  lng?: number;
  label?: string;
  ttlSeconds?: number;
}

export async function mintEvalBearerToken(input: MintTokenInput) {
  const normalizedEmail = input.email ? normalizeEmail(input.email) : undefined;

  // Hard security boundary: never allow /api/eval/token to impersonate or
  // modify a real password-authenticated customer account.
  const existingByExternal = await prisma.user.findUnique({
    where: { externalId: input.externalUserId },
    select: { id: true, authType: true, passwordHash: true }
  });
  if (
    existingByExternal &&
    (existingByExternal.authType === "customer" || existingByExternal.passwordHash !== null)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Cannot mint an eval token for a registered customer account.",
      403
    );
  }

  if (normalizedEmail) {
    const existingByEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, externalId: true, authType: true, passwordHash: true }
    });
    if (
      existingByEmail &&
      (existingByEmail.authType === "customer" || existingByEmail.passwordHash !== null)
    ) {
      throw new AppError(
        "FORBIDDEN",
        "Cannot mint an eval token using a registered customer email.",
        403
      );
    }
  }

  const normalizedAllergens = input.allergens
    ? Array.from(new Set(input.allergens.map(normalizeAllergenToken)))
    : undefined;

  const user = await prisma.user.upsert({
    where: { externalId: input.externalUserId },
    update: {
      ...(input.name ? { name: input.name } : {}),
      ...(normalizedEmail ? { email: normalizedEmail } : {}),
      ...(input.dietaryPreference ? { dietaryPreference: input.dietaryPreference } : {}),
      ...(normalizedAllergens !== undefined
        ? { allergensJson: JSON.stringify(normalizedAllergens) }
        : {}),
      ...(typeof input.defaultBudgetRupees === "number"
        ? { defaultBudgetPaise: Math.round(input.defaultBudgetRupees * 100) }
        : {}),
      ...(input.defaultAddress ? { defaultAddress: input.defaultAddress } : {}),
      ...(typeof input.lat === "number" ? { lat: input.lat } : {}),
      ...(typeof input.lng === "number" ? { lng: input.lng } : {})
    },
    create: {
      externalId: input.externalUserId,
      name: input.name ?? `User ${input.externalUserId}`,
      email: normalizedEmail ?? null,
      authType: "eval",
      passwordHash: null,
      dietaryPreference: input.dietaryPreference ?? "ANY",
      defaultBudgetPaise: Math.round((input.defaultBudgetRupees ?? 500) * 100),
      allergensJson: JSON.stringify(normalizedAllergens ?? []),
      defaultAddress: input.defaultAddress ?? "100 Feet Road, Indiranagar, Bengaluru",
      lat: input.lat ?? 12.9716,
      lng: input.lng ?? 77.6101
    }
  });

  const ttlSeconds = Math.min(
    Math.max(input.ttlSeconds ?? APP_CONFIG.authTokenTtlSeconds, 60),
    60 * 60 * 24 * 30
  );
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashBearerToken(rawToken);

  await prisma.authToken.create({
    data: {
      tokenHash,
      userId: user.id,
      label: input.label ?? "eval",
      expiresAt
    }
  });

  return {
    token: rawToken,
    tokenType: "Bearer" as const,
    userId: user.id,
    externalUserId: user.externalId,
    expiresAt: expiresAt.toISOString(),
    ttlSeconds,
    user: toPublicUserDTO(user)
  };
}

export function verifyEvalBootstrapKey(request: Request): void {
  const configured = APP_CONFIG.evalBootstrapKey;
  if (!configured) return; // Unrestricted in local dev when unset

  const headerKey = request.headers.get("x-eval-key")?.trim();
  const bearer = extractBearerToken(request);
  const provided = headerKey || bearer || "";

  if (!provided) {
    throw new AppError("UNAUTHORIZED", "Missing x-eval-key header for token minting.", 401);
  }

  const expectedBuf = Buffer.from(configured, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError("UNAUTHORIZED", "Invalid eval bootstrap key.", 401);
  }
}
