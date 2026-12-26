import { NextResponse } from "next/server";
import { getMenu } from "@/lib/commerce/service";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuthenticatedUser(request);
    const data = await getMenu(user, (await params).id);
    return NextResponse.json(data.restaurant);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

