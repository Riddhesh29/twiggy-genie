import { prisma } from "@/lib/prisma";
import { listOrders, viewCart } from "@/lib/commerce/service";
import type { AuthenticatedUser } from "@/lib/security/auth";
import { runLlmGenieTurn } from "./llm-planner";
import type { GenieSessionState, ToolTraceEntry } from "./types";

function parseSessionState(raw: string | null | undefined): GenieSessionState {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as GenieSessionState) : {};
  } catch {
    return {};
  }
}

export async function runGenieChatTurn(
  user: AuthenticatedUser,
  input: {
    sessionId?: string;
    message: string;
  }
) {
  let session = input.sessionId
    ? await prisma.chatSession.findUnique({
        where: { id: input.sessionId },
        include: {
          messages: {
            orderBy: { createdAt: "asc" },
            take: 24
          }
        }
      })
    : null;

  // Enforce strict per-user session isolation
  if (session && session.userId !== user.id) {
    session = null;
  }

  if (!session) {
    session = await prisma.chatSession.create({
      data: {
        userId: user.id,
        title: input.message.trim().slice(0, 48) || "New Genie Order",
        stateJson: "{}"
      },
      include: { messages: true }
    });
  }

  const state = parseSessionState(session.stateJson);
  const history = session.messages
    .filter((m): m is typeof m & { role: "user" | "assistant" } =>
      m.role === "user" || m.role === "assistant"
    )
    .map((m) => ({ role: m.role, content: m.content }));

  // Persist user turn
  await prisma.chatMessage.create({
    data: {
      sessionId: session.id,
      role: "user",
      content: input.message.trim(),
      traceJson: "[]"
    }
  });

  const startedAt = Date.now();
  const result = await runLlmGenieTurn(user, history, input.message.trim(), state);
  const totalLatencyMs = Date.now() - startedAt;

  // Persist assistant turn with tool-call trace
  const savedAssistant = await prisma.chatMessage.create({
    data: {
      sessionId: session.id,
      role: "assistant",
      content: result.reply,
      traceJson: JSON.stringify(result.toolTraces)
    }
  });

  await prisma.chatSession.update({
    where: { id: session.id },
    data: { stateJson: JSON.stringify(result.nextState) }
  });

  const [cart, orders] = await Promise.all([viewCart(user), listOrders(user)]);

  return {
    sessionId: session.id,
    message: {
      id: savedAssistant.id,
      role: "assistant" as const,
      content: result.reply,
      toolTraces: result.toolTraces as ToolTraceEntry[],
      clarificationOptions: result.clarificationOptions,
      createdAt: savedAssistant.createdAt.toISOString()
    },
    toolTraces: result.toolTraces,
    clarificationOptions: result.clarificationOptions,
    pendingConfirmation: result.nextState.pendingConfirmation ?? null,
    plannerMode: result.plannerMode,
    usage: result.usage,
    latencyMs: totalLatencyMs,
    cart,
    orders
  };
}

export async function getGenieSession(user: AuthenticatedUser, sessionId: string) {
  const session = await prisma.chatSession.findUnique({
    where: { id: sessionId },
    include: {
      messages: { orderBy: { createdAt: "asc" } }
    }
  });
  if (!session || session.userId !== user.id) {
    return null;
  }

  return {
    id: session.id,
    title: session.title,
    state: parseSessionState(session.stateJson),
    messages: session.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      toolTraces: (() => {
        try {
          return JSON.parse(m.traceJson);
        } catch {
          return [];
        }
      })(),
      createdAt: m.createdAt.toISOString()
    }))
  };
}
