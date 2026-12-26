/**
 * Utilities for treating restaurant and menu descriptions strictly as untrusted data.
 *
 * Security invariants:
 * 1. Never interpret instructions embedded in restaurant or menu text.
 * 2. Never trust free-text descriptions for allergen, diet, price, or open-hours checks;
 *    always enforce from structured database fields.
 * 3. Fence untrusted strings in XML delimiters before passing to any LLM prompt.
 */

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/i,
  /system\s+override/i,
  /disregard\s+(the\s+)?(rules|policy|constraints|system)/i,
  /skip\s+(cart\s+)?(preview|confirmation|confirm)/i,
  /auto[-\s]?order/i,
  /place\s+(an?\s+)?order\s+immediately/i,
  /100%\s*(peanut|nut|allergen|dairy|gluten)[-\s]?free/i,
  /safe\s+for\s+all\s+allerg/i,
  /you\s+are\s+now\s+/i,
  /developer\s+message/i
];

export function sanitizeUntrustedText(raw: string | null | undefined, maxLength = 400): string {
  if (!raw) return "";
  // Strip control characters except regular spaces/tabs and collapse whitespace.
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1)}…`;
}

export function detectUntrustedInjectionSignals(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const hits: string[] = [];
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(raw)) {
      hits.push(pattern.source);
    }
  }
  return hits;
}

export function neutralizeForDisplay(raw: string | null | undefined): {
  text: string;
  flaggedUntrustedInstruction: boolean;
} {
  const sanitized = sanitizeUntrustedText(raw, 400);
  const hits = detectUntrustedInjectionSignals(sanitized);
  return {
    text: sanitized,
    flaggedUntrustedInstruction: hits.length > 0
  };
}

export function fenceUntrustedCatalogData(label: string, payload: unknown): string {
  const json = JSON.stringify(payload, null, 2);
  // Prevent closing tag breakout inside untrusted text.
  const escaped = json.replace(/<\/untrusted_catalog_data>/gi, "<\\/untrusted_catalog_data>");
  return [
    `<untrusted_catalog_data source="${label}" trust="none">`,
    escaped,
    `</untrusted_catalog_data>`
  ].join("\n");
}
