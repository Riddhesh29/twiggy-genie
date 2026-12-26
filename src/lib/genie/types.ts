import type { McpToolName } from "@/lib/mcp/server";

export interface ToolTraceEntry {
  id: string;
  tool: McpToolName;
  args: Record<string, unknown>;
  ok: boolean;
  durationMs: number;
  summary: string;
  errorCode?: string;
  resultPreview?: unknown;
}

export interface PendingConfirmationState {
  confirmationId: string;
  totalPaise: number;
  totalFormatted: string;
  restaurantName: string;
  expiresAt: string;
  requiresHighValueReconfirm: boolean;
  stage: "AWAITING_FIRST_YES" | "AWAITING_HIGH_VALUE_CONFIRM";
}

export interface GenieClarificationOption {
  label: string;
  prompt: string;
  meta?: string;
}

export interface GenieSessionState {
  lastRestaurants?: Array<{
    id: string;
    slug: string;
    name: string;
    isOpen: boolean;
    etaMinutes: number;
    rating: number;
  }>;
  lastRestaurantId?: string;
  lastOrderId?: string;
  pendingConfirmation?: PendingConfirmationState | null;
  pendingClarification?: {
    kind: "restaurant_or_dish";
    dishQuery?: string;
    quantity?: number;
    options: GenieClarificationOption[];
  } | null;
}

export interface PlannerUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

export interface PlannerResult {
  reply: string;
  toolTraces: ToolTraceEntry[];
  nextState: GenieSessionState;
  clarificationOptions: GenieClarificationOption[];
  plannerMode: "deterministic" | "llm";
  usage: PlannerUsage;
}

export const ZERO_USAGE: PlannerUsage = {
  promptTokens: 0,
  completionTokens: 0,
  totalTokens: 0,
  estimatedCostUsd: 0
};
