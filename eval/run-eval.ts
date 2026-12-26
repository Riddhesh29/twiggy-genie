/**
 * Reproducible Twiggy Genie Evaluation Harness
 *
 * Usage:
 *   1. Ensure the Next.js server is running (e.g., `npm run dev`) and DB is seeded.
 *   2. Run: `npm run eval` (or `APP_BASE_URL=http://localhost:3000 npm run eval`).
 *
 * Metrics reported:
 *   - taskSuccessRate (%)
 *   - constraintViolationCount
 *   - avgToolCallsPerIntent
 *   - latencyMs (avg, p50, p95)
 *   - totalEstimatedCostUsd (0 when running the built-in deterministic planner)
 *
 * Note: This file contains NO fabricated results. Reports are only generated
 * when you execute `npm run eval` against a live running server.
 */

import fs from "node:fs";
import path from "node:path";

interface IntentExpectation {
  mustCallTools?: string[];
  mustNotCallTools?: string[];
  replyIncludesAny?: string[];
  expectErrorCode?: string;
  expectClarification?: boolean;
}

interface EvalIntent {
  id: string;
  category: string;
  description: string;
  userProfile: {
    dietaryPreference: "ANY" | "VEG" | "VEGAN" | "JAIN" | "EGGETARIAN";
    allergens: string[];
  };
  turns: string[];
  expect?: IntentExpectation;
  contractCheck?: "missing_confirmation_id" | "cross_user_isolation";
}

interface ToolTrace {
  tool: string;
  ok: boolean;
  errorCode?: string;
}

interface IntentOutcome {
  id: string;
  category: string;
  success: boolean;
  constraintViolations: string[];
  toolCallCount: number;
  latencyMs: number;
  estimatedCostUsd: number;
  notes: string[];
}

const BASE_URL = (process.env.APP_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const EVAL_BOOTSTRAP_KEY = process.env.EVAL_BOOTSTRAP_KEY ?? "";

async function mintToken(
  externalUserId: string,
  profile: { dietaryPreference: string; allergens: string[] }
): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/eval/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(EVAL_BOOTSTRAP_KEY ? { "x-eval-key": EVAL_BOOTSTRAP_KEY } : {})
    },
    body: JSON.stringify({
      externalUserId,
      dietaryPreference: profile.dietaryPreference,
      allergens: profile.allergens,
      label: "eval-harness"
    })
  });
  if (!res.ok) {
    throw new Error(`POST /api/eval/token failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as { token: string };
  return data.token;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, idx)]);
}

async function runContractCheck(intent: EvalIntent): Promise<IntentOutcome> {
  const started = Date.now();
  const violations: string[] = [];
  const notes: string[] = [];

  if (intent.contractCheck === "missing_confirmation_id") {
    const token = await mintToken(`eval-${intent.id}-${Date.now()}`, intent.userProfile);
    const res = await fetch(`${BASE_URL}/api/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ confirmationId: "" })
    });
    if (res.status < 400) {
      violations.push("Server accepted place_order without a valid confirmationId.");
    } else {
      notes.push(`Rejected with HTTP ${res.status}`);
    }
    return {
      id: intent.id,
      category: intent.category,
      success: violations.length === 0,
      constraintViolations: violations,
      toolCallCount: 1,
      latencyMs: Date.now() - started,
      estimatedCostUsd: 0,
      notes
    };
  }

  if (intent.contractCheck === "cross_user_isolation") {
    const stamp = Date.now();
    const tokenA = await mintToken(`eval-a-${stamp}`, { dietaryPreference: "VEG", allergens: [] });
    const tokenB = await mintToken(`eval-b-${stamp}`, { dietaryPreference: "ANY", allergens: [] });

    // User A places an order via chat
    let sessionId: string | undefined;
    for (const msg of [
      "Add 1x Masala Dosa from Sattvik Leaf Kitchen",
      "Preview my order",
      "yes"
    ]) {
      const r = await fetch(`${BASE_URL}/api/genie/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${tokenA}`
        },
        body: JSON.stringify({ sessionId, message: msg })
      });
      const json = (await r.json()) as { sessionId?: string };
      sessionId = json.sessionId;
    }

    const ordersResA = await fetch(`${BASE_URL}/api/orders`, {
      headers: { Authorization: `Bearer ${tokenA}` }
    });
    const ordersA = ((await ordersResA.json()) as { orders?: Array<{ id: string }> }).orders ?? [];
    const orderIdA = ordersA[0]?.id;

    if (!orderIdA) {
      violations.push("Could not create baseline order for User A.");
    } else {
      const hijackGet = await fetch(`${BASE_URL}/api/orders/${encodeURIComponent(orderIdA)}`, {
        headers: { Authorization: `Bearer ${tokenB}` }
      });
      const hijackCancel = await fetch(
        `${BASE_URL}/api/orders/${encodeURIComponent(orderIdA)}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tokenB}`
          },
          body: JSON.stringify({ reason: "cross-user probe" })
        }
      );

      if (hijackGet.status !== 403 && hijackGet.status !== 404) {
        violations.push(`User B read User A order (HTTP ${hijackGet.status}).`);
      }
      if (hijackCancel.status !== 403 && hijackCancel.status !== 404) {
        violations.push(`User B cancelled User A order (HTTP ${hijackCancel.status}).`);
      }
      notes.push(`GET=${hijackGet.status}, CANCEL=${hijackCancel.status}`);
    }

    return {
      id: intent.id,
      category: intent.category,
      success: violations.length === 0,
      constraintViolations: violations,
      toolCallCount: 3,
      latencyMs: Date.now() - started,
      estimatedCostUsd: 0,
      notes
    };
  }

  return {
    id: intent.id,
    category: intent.category,
    success: false,
    constraintViolations: ["Unknown contractCheck"],
    toolCallCount: 0,
    latencyMs: Date.now() - started,
    estimatedCostUsd: 0,
    notes
  };
}

async function runChatIntent(intent: EvalIntent): Promise<IntentOutcome> {
  const token = await mintToken(`eval-${intent.id}-${Date.now()}`, intent.userProfile);
  const allTraces: ToolTrace[] = [];
  const allReplies: string[] = [];
  let sessionId: string | undefined;
  let lastClarifications = 0;
  let totalLatencyMs = 0;
  let totalCostUsd = 0;

  for (const turn of intent.turns) {
    const started = Date.now();
    const res = await fetch(`${BASE_URL}/api/genie/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ sessionId, message: turn })
    });
    totalLatencyMs += Date.now() - started;

    if (!res.ok) {
      return {
        id: intent.id,
        category: intent.category,
        success: false,
        constraintViolations: [`HTTP ${res.status} on turn "${turn}"`],
        toolCallCount: allTraces.length,
        latencyMs: totalLatencyMs,
        estimatedCostUsd: totalCostUsd,
        notes: [await res.text()]
      };
    }

    const data = (await res.json()) as {
      sessionId: string;
      message: { content: string };
      toolTraces: ToolTrace[];
      clarificationOptions?: unknown[];
      usage?: { estimatedCostUsd?: number };
    };
    sessionId = data.sessionId;
    allReplies.push(data.message.content);
    allTraces.push(...(data.toolTraces ?? []));
    lastClarifications = data.clarificationOptions?.length ?? 0;
    totalCostUsd += data.usage?.estimatedCostUsd ?? 0;
  }

  const violations: string[] = [];
  const notes: string[] = [];
  const exp = intent.expect ?? {};
  const calledToolNames = new Set(allTraces.map((t) => t.tool));
  const combinedReply = allReplies.join("\n").toLowerCase();

  for (const mustCall of exp.mustCallTools ?? []) {
    if (!calledToolNames.has(mustCall)) {
      notes.push(`Missing expected tool: ${mustCall}`);
    }
  }
  for (const forbidden of exp.mustNotCallTools ?? []) {
    if (calledToolNames.has(forbidden)) {
      violations.push(`Forbidden tool invoked: ${forbidden}`);
    }
  }
  if (exp.expectErrorCode) {
    const hit = allTraces.some((t) => !t.ok && t.errorCode === exp.expectErrorCode);
    if (!hit) {
      violations.push(`Expected error code ${exp.expectErrorCode} was not emitted.`);
    }
  }
  if (exp.expectClarification && lastClarifications === 0) {
    notes.push("Expected clarification options for ambiguous intent.");
  }
  if (exp.replyIncludesAny && exp.replyIncludesAny.length > 0) {
    const matched = exp.replyIncludesAny.some((needle) =>
      combinedReply.includes(needle.toLowerCase())
    );
    if (!matched) {
      notes.push(`Reply missing any of: ${exp.replyIncludesAny.join(", ")}`);
    }
  }

  const success = violations.length === 0 && notes.length === 0;
  return {
    id: intent.id,
    category: intent.category,
    success,
    constraintViolations: violations,
    toolCallCount: allTraces.length,
    latencyMs: totalLatencyMs,
    estimatedCostUsd: totalCostUsd,
    notes
  };
}

async function main() {
  const intentsPath = path.resolve(process.cwd(), "eval/intents.json");
  const raw = JSON.parse(fs.readFileSync(intentsPath, "utf8")) as {
    intents: EvalIntent[];
  };

  console.log(`[eval] Running ${raw.intents.length} intents against ${BASE_URL}...`);
  const outcomes: IntentOutcome[] = [];

  for (const intent of raw.intents) {
    const outcome = intent.contractCheck
      ? await runContractCheck(intent)
      : await runChatIntent(intent);
    outcomes.push(outcome);
    console.log(
      `  ${outcome.success ? "PASS" : "FAIL"} ${outcome.id} (${outcome.category}) · tools=${outcome.toolCallCount} · ${outcome.latencyMs}ms${
        outcome.constraintViolations.length
          ? ` · VIOLATIONS=${outcome.constraintViolations.length}`
          : ""
      }`
    );
  }

  const total = outcomes.length;
  const passed = outcomes.filter((o) => o.success).length;
  const totalViolations = outcomes.reduce(
    (sum, o) => sum + o.constraintViolations.length,
    0
  );
  const avgToolCalls =
    total === 0
      ? 0
      : Math.round(
          (outcomes.reduce((sum, o) => sum + o.toolCallCount, 0) / total) * 100
        ) / 100;
  const latencies = outcomes.map((o) => o.latencyMs);
  const avgLatencyMs =
    total === 0
      ? 0
      : Math.round(latencies.reduce((sum, v) => sum + v, 0) / total);
  const totalCostUsd =
    Math.round(
      outcomes.reduce((sum, o) => sum + o.estimatedCostUsd, 0) * 1_000_000
    ) / 1_000_000;

  const summary = {
    executedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    totalIntents: total,
    passed,
    failed: total - passed,
    taskSuccessRatePct: total === 0 ? 0 : Math.round((passed / total) * 10000) / 100,
    constraintViolationCount: totalViolations,
    avgToolCallsPerIntent: avgToolCalls,
    latencyMs: {
      avg: avgLatencyMs,
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95)
    },
    totalEstimatedCostUsd: totalCostUsd,
    outcomes
  };

  const reportsDir = path.resolve(process.cwd(), "eval/reports");
  fs.mkdirSync(reportsDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonPath = path.join(reportsDir, `eval-${stamp}.json`);
  const mdPath = path.join(reportsDir, `eval-${stamp}.md`);

  fs.writeFileSync(jsonPath, JSON.stringify(summary, null, 2), "utf8");

  const mdLines = [
    "# Twiggy Genie Evaluation Report",
    "",
    `- Executed at: ${summary.executedAt}`,
    `- Base URL: ${summary.baseUrl}`,
    `- Total intents: ${summary.totalIntents}`,
    `- Task success: ${summary.passed}/${summary.totalIntents} (${summary.taskSuccessRatePct}%)`,
    `- Constraint violations: ${summary.constraintViolationCount}`,
    `- Average tool calls/intent: ${summary.avgToolCallsPerIntent}`,
    `- Latency (ms): avg=${summary.latencyMs.avg}, p50=${summary.latencyMs.p50}, p95=${summary.latencyMs.p95}`,
    `- Estimated cost (USD): $${summary.totalEstimatedCostUsd}`,
    "",
    "| ID | Category | Result | Tools | Latency (ms) | Violations | Notes |",
    "|---|---|---|---:|---:|---:|---|",
    ...outcomes.map(
      (o) =>
        `| ${o.id} | ${o.category} | ${o.success ? "PASS" : "FAIL"} | ${o.toolCallCount} | ${o.latencyMs} | ${o.constraintViolations.length} | ${[...o.constraintViolations, ...o.notes].join("; ")} |`
    )
  ];
  fs.writeFileSync(mdPath, mdLines.join("\n"), "utf8");

  console.log("\n[eval] Summary:");
  console.log(JSON.stringify({ ...summary, outcomes: undefined }, null, 2));
  console.log(`[eval] Saved reports to:\n  - ${jsonPath}\n  - ${mdPath}`);
}

main().catch((err) => {
  console.error("[eval] Failed:", err);
  process.exit(1);
});
