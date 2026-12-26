import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { APP_CONFIG } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const restaurantCount = await prisma.restaurant.count();
    return NextResponse.json({
      ok: true,
      service: APP_CONFIG.appName,
      mcpEndpoint: "/mcp",
      tokenEndpoint: "/api/eval/token",
      plannerMode: APP_CONFIG.llm.apiKey ? "llm" : "deterministic",
      restaurantCount,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : "Database unavailable"
      },
      { status: 503 }
    );
  }
}
