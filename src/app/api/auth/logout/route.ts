import { NextResponse } from "next/server";
import {
  buildClearSessionCookieHeader,
  extractBearerToken,
  extractSessionCookie,
  revokeSessionToken
} from "@/lib/security/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const sessionToken = extractSessionCookie(request) ?? extractBearerToken(request);
  await revokeSessionToken(sessionToken);

  const response = NextResponse.json({ authenticated: false, loggedOut: true });
  response.headers.set("Set-Cookie", buildClearSessionCookieHeader(request));
  return response;
}
