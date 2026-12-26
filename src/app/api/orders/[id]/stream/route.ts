import { trackOrder } from "@/lib/commerce/service";
import {
  authenticateBearerToken,
  extractBearerToken,
  extractSessionCookie
} from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Live Server-Sent Events (SSE) order tracker.
 * Authenticates via:
 *   1. Authorization: Bearer <token> (CLI/eval callers)
 *   2. HttpOnly `tg_session` cookie (same-origin browser EventSource)
 *   3. `?token=<token>` fallback for non-cookie EventSource clients
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { searchParams } = new URL(request.url);
    const rawToken =
      extractBearerToken(request) ??
      extractSessionCookie(request) ??
      searchParams.get("token");
    const user = await authenticateBearerToken(rawToken);

    // Validate ownership before opening SSE stream
    const initialOrder = await trackOrder(user, (await params).id);
    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        let closed = false;
        let lastEventKey = `${initialOrder.status}:${initialOrder.events.length}`;

        const sendEvent = (event: string, data: unknown) => {
          if (closed) return;
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        };

        sendEvent("order", initialOrder);

        if (
          initialOrder.status === "DELIVERED" ||
          initialOrder.status === "CANCELLED"
        ) {
          closed = true;
          controller.close();
          return;
        }

        const interval = setInterval(async () => {
          if (closed) {
            clearInterval(interval);
            return;
          }
          try {
            const latest = await trackOrder(user, (await params).id);
            const key = `${latest.status}:${latest.events.length}`;
            if (key !== lastEventKey) {
              lastEventKey = key;
              sendEvent("order", latest);
            } else {
              sendEvent("heartbeat", { timestamp: new Date().toISOString() });
            }

            if (latest.status === "DELIVERED" || latest.status === "CANCELLED") {
              closed = true;
              clearInterval(interval);
              controller.close();
            }
          } catch {
            closed = true;
            clearInterval(interval);
            controller.close();
          }
        }, 3000);

        request.signal.addEventListener("abort", () => {
          closed = true;
          clearInterval(interval);
          try {
            controller.close();
          } catch {
            // Stream already closed
          }
        });
      }
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive"
      }
    });
  } catch (error) {
    return errorToJsonResponse(error);
  }
}

