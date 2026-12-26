import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createTwiggyMcpServer } from "@/lib/mcp/server";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { AppError } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept, Mcp-Session-Id"
};

function jsonRpcErrorResponse(status: number, code: number, message: string) {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code, message },
      id: null
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        ...CORS_HEADERS
      }
    }
  );
}

/**
 * Exact remote MCP endpoint: POST /mcp
 * Uses stateless Streamable HTTP transport bound per-request to the
 * authenticated Bearer token user.
 */
export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });

    const server = createTwiggyMcpServer(user);
    await server.connect(transport);

    const response = await transport.handleRequest(request);
    // Attach CORS headers without consuming the body
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(CORS_HEADERS)) {
      headers.set(k, v);
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  } catch (error) {
    if (error instanceof AppError) {
      return jsonRpcErrorResponse(error.status, -32001, `${error.code}: ${error.message}`);
    }
    console.error("[mcp] Unhandled error:", error);
    return jsonRpcErrorResponse(
      500,
      -32603,
      error instanceof Error ? error.message : "Internal MCP server error"
    );
  }
}

export async function GET() {
  return jsonRpcErrorResponse(
    405,
    -32000,
    "Stateless MCP endpoint accepts JSON-RPC POST requests only."
  );
}

export async function DELETE() {
  return jsonRpcErrorResponse(
    405,
    -32000,
    "Stateless MCP endpoint does not manage persistent sessions."
  );
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
