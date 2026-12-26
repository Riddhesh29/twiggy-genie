"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, ChevronRight, Terminal, XCircle } from "lucide-react";
import type { ToolTrace } from "./ui-utils";

interface ToolTraceDrawerProps {
  traces: ToolTrace[];
}

export function ToolTraceDrawer({ traces }: ToolTraceDrawerProps) {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!traces || traces.length === 0) return null;

  const failedCount = traces.filter((t) => !t.ok).length;
  const totalMs = traces.reduce((sum, t) => sum + (t.durationMs ?? 0), 0);

  return (
    <div className="overflow-hidden rounded-xl border border-tg-outline-variant bg-tg-surface-low text-xs shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors duration-state-change hover:bg-tg-surface-container"
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Terminal
            className={`h-4 w-4 shrink-0 ${failedCount > 0 ? "text-tg-error" : "text-tg-secondary"}`}
            aria-hidden="true"
          />
          <span className="truncate font-mono text-[12px] font-medium text-tg-on-surface">
            MCP Trace • {traces.length} tool call{traces.length === 1 ? "" : "s"}{" "}
            {failedCount > 0 ? `(${failedCount} blocked)` : "completed"}
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-2">
          <span className="font-mono text-[12px] font-medium tabular-nums text-tg-secondary">
            {totalMs} ms
          </span>
          {open ? (
            <ChevronDown className="h-3.5 w-3.5 text-tg-on-surface-variant" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-tg-on-surface-variant" aria-hidden="true" />
          )}
        </span>
      </button>

      {open && (
        <div className="divide-y divide-tg-outline-variant border-t border-tg-outline-variant">
          {traces.map((trace, idx) => {
            const isExpanded = expandedId === trace.id;
            return (
              <div key={trace.id} className="px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : trace.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    {trace.ok ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-tg-secondary" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-tg-error" aria-hidden="true" />
                    )}
                    <span className="font-mono text-[12px] text-tg-on-surface-variant">
                      {idx + 1}.
                    </span>
                    <code className="truncate font-mono text-[12px] font-medium text-tg-on-surface">
                      {trace.tool}
                    </code>
                    <span
                      className={`truncate font-mono text-[11px] ${
                        trace.ok ? "text-tg-secondary" : "text-tg-error"
                      }`}
                    >
                      {trace.summary}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-tg-outline">
                    {trace.durationMs} ms
                  </span>
                </button>

                {isExpanded && (
                  <div className="mt-2.5 space-y-2 pl-5">
                    <div>
                      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-tg-outline">
                        Arguments
                      </div>
                      <pre className="scrollbar-thin max-h-32 overflow-auto rounded-lg bg-tg-inverse-surface p-2.5 font-mono text-[11px] text-tg-inverse-on-surface">
                        {JSON.stringify(trace.args, null, 2)}
                      </pre>
                    </div>
                    {trace.resultPreview !== undefined && (
                      <div>
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-tg-outline">
                          {trace.ok ? "Result Snapshot" : "Policy Error"}
                        </div>
                        <pre className="scrollbar-thin max-h-40 overflow-auto rounded-lg bg-tg-inverse-surface p-2.5 font-mono text-[11px] text-tg-inverse-on-surface">
                          {JSON.stringify(trace.resultPreview, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
