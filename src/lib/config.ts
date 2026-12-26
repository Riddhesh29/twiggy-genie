function intEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function floatEnv(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const APP_CONFIG = {
  appName: "Twiggy Genie",
  appBaseUrl: process.env.APP_BASE_URL ?? "http://localhost:3000",
  evalBootstrapKey: process.env.EVAL_BOOTSTRAP_KEY?.trim() || "",
  authTokenTtlSeconds: intEnv("AUTH_TOKEN_TTL_SECONDS", 86400),
  sessionCookieName: "tg_session",
  sessionTtlSeconds: intEnv("SESSION_TTL_SECONDS", 60 * 60 * 24 * 7), // 7 days
  emailVerification: {
    required: process.env.CUSTOMER_EMAIL_VERIFICATION_REQUIRED?.trim().toLowerCase() !== "false",
    tokenTtlSeconds: intEnv("VERIFICATION_TOKEN_TTL_SECONDS", 86400), // 24h
    resendCooldownSeconds: intEnv("VERIFICATION_RESEND_COOLDOWN_SECONDS", 60),
    maxPerHour: intEnv("VERIFICATION_MAX_PER_HOUR", 5),
    signingSecret: process.env.VERIFICATION_SIGNING_SECRET?.trim() || ""
  },
  smtp: {
    host: process.env.SMTP_HOST?.trim() || "",
    port: intEnv("SMTP_PORT", 587),
    secure: process.env.SMTP_SECURE?.trim().toLowerCase() === "true",
    user: process.env.SMTP_USER?.trim() || "",
    password: process.env.SMTP_PASSWORD ?? "",
    from: process.env.SMTP_FROM?.trim() || ""
  },
  confirmationTtlSeconds: intEnv("CONFIRMATION_TTL_SECONDS", 600),
  highValueThresholdPaise: intEnv("HIGH_VALUE_THRESHOLD_PAISE", 200000), // ₹2,000.00
  gstRate: 0.05, // 5% GST
  deliverySpeedKmh: floatEnv("DELIVERY_SPEED_KMH", 22),
  deliveryDispatchBufferMin: intEnv("DELIVERY_DISPATCH_BUFFER_MIN", 4),
  orderSimStepSeconds: intEnv("ORDER_SIM_STEP_SECONDS", 25),
  llm: {
    provider: process.env.LLM_PROVIDER ?? "deterministic",
    apiKey: process.env.LLM_API_KEY?.trim() || "",
    baseUrl: (process.env.LLM_BASE_URL ?? "https://api.openai.com/v1").replace(/\/$/, ""),
    model: process.env.LLM_MODEL ?? "gpt-4o-mini",
    inputCostPer1MUsd: floatEnv("LLM_INPUT_COST_PER_1M_USD", 0.15),
    outputCostPer1MUsd: floatEnv("LLM_OUTPUT_COST_PER_1M_USD", 0.6)
  }
} as const;

export const DIETARY_PREFERENCES = ["ANY", "NON_VEG", "VEG", "VEGAN", "JAIN", "EGGETARIAN"] as const;
export type DietaryPreference = (typeof DIETARY_PREFERENCES)[number];

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED"
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const CANCELLABLE_STATUSES: ReadonlySet<OrderStatus> = new Set(["PLACED", "ACCEPTED"]);
