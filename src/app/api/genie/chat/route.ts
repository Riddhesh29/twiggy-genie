import { NextResponse } from "next/server";
import { z } from "zod";
import { runGenieChatTurn } from "@/lib/genie/orchestrator";
import { requireAuthenticatedUser } from "@/lib/security/auth";
import { errorToJsonResponse } from "@/lib/security/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const chatSchema = z.object({
  sessionId: z.string().min(1).optional(),
  message: z.string().min(1).max(2000)
});

export async function POST(request: Request) {
  try {
    const user = await requireAuthenticatedUser(request);
    const body = chatSchema.parse(await request.json());
    if (request.headers.get("accept")?.includes("text/event-stream")) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          const send = (event: string, data: unknown) =>
            controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
          void (async () => {
            try {
              send("progress", { message: "Planning your request…" });
              const result = await runGenieChatTurn(user, body);
              for (const trace of result.toolTraces) send("trace", trace);
              const characters = Array.from(result.message.content);
              for (let index = 0; index < characters.length; index += 32) {
                send("token", { text: characters.slice(index, index + 32).join("") });
              }
              send("done", result);
            } catch (error) {
              send("error", { message: error instanceof Error ? error.message : "Chat request failed." });
            } finally {
              controller.close();
            }
          })();
        }
      });
      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive"
        }
      });
    }
    const result = await runGenieChatTurn(user, body);
    return NextResponse.json(result);
  } catch (error) {
    return errorToJsonResponse(error);
  }
}
