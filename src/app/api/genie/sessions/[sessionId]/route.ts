import { NextResponse } from "next/server";
import { getGenieSession } from "@/lib/genie/orchestrator";
import { prisma } from "@/lib/prisma";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { AppError, errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const session = await getGenieSession(user, (await params).sessionId);
    if (!session) {
      throw new AppError("SESSION_NOT_FOUND", "Chat session not found.", 404);
    }
    return NextResponse.json(session);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const existing = await prisma.chatSession.findUnique({
      where: { id: (await params).sessionId },
      select: { id: true, userId: true }
    });
    if (!existing || existing.userId !== user.id) {
      throw new AppError("SESSION_NOT_FOUND", "Chat session not found.", 404);
    }
    await prisma.chatSession.delete({ where: { id: (await params).sessionId } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

