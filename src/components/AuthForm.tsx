"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { GenieBowl } from "./GenieBowl";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  MailCheck,
  ShieldCheck,
  Sparkles,
  Eye,
  EyeOff
} from "lucide-react";

interface AuthFormProps {
  mode: "signin" | "signup";
  redirectTo?: string;
  verificationRequired?: boolean;
}

interface VerificationState {
  email: string;
  emailDeliveryConfigured: boolean;
  verificationEmailSent: boolean;
  message: string;
}

export function AuthForm({ mode, redirectTo = "/", verificationRequired = true }: AuthFormProps) {
  const router = useRouter();
  const isSignup = mode === "signup";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [dietaryPreference, setDietaryPreference] = useState("ANY");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [defaultBudgetRupees, setDefaultBudgetRupees] = useState(500);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [verificationState, setVerificationState] = useState<VerificationState | null>(null);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendFeedback, setResendFeedback] = useState<{
    kind: "sent" | "unavailable" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleResend = async (targetEmail: string) => {
    const normalized = targetEmail.trim().toLowerCase();
    if (!normalized || resending || resendCooldown > 0) return;
    setResending(true);
    setResendFeedback(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: normalized })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const wait = Number(data?.error?.details?.retryAfterSeconds ?? 60);
        setResendCooldown(wait);
        setResendFeedback({
          kind: "error",
          text: data?.error?.message ?? `Please wait ${wait} seconds before resending.`
        });
        return;
      }
      if (!res.ok) {
        setResendFeedback({
          kind: "error",
          text: data?.error?.message ?? "Could not resend verification email."
        });
        return;
      }
      if (!data.emailDeliveryConfigured) {
        setResendFeedback({
          kind: "unavailable",
          text: data.message ?? "Email delivery is not configured. No email was sent."
        });
        return;
      }
      if (data.verificationEmailSent) {
        setResendCooldown(Number(data.cooldownSeconds ?? 60));
        setResendFeedback({
          kind: "sent",
          text: data.message ?? "A fresh verification link has been sent."
        });
      } else {
        setResendFeedback({
          kind: "unavailable",
          text: data.message ?? "Verification email was not sent."
        });
      }
    } catch {
      setResendFeedback({
        kind: "error",
        text: "Unable to reach the server. Please try again."
      });
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setResendFeedback(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (isSignup && trimmedName.length < 2) {
      setError("Please enter a display name (at least 2 characters).");
      return;
    }
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (isSignup && password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSignup ? "/api/auth/signup" : "/api/auth/signin";
      const payload = isSignup
        ? { name: trimmedName, email: trimmedEmail, password, dietaryPreference, allergens, defaultBudgetRupees }
        : { email: trimmedEmail, password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorCode(data?.error?.code ?? null);
        setError(
          data?.error?.message ??
            (isSignup ? "Could not create account." : "Invalid email or password.")
        );
        return;
      }

      // Clear password field immediately.
      setPassword("");

      if (isSignup && data.verificationRequired) {
        setVerificationState({
          email: data.email ?? trimmedEmail,
          emailDeliveryConfigured: Boolean(data.emailDeliveryConfigured),
          verificationEmailSent: Boolean(data.verificationEmailSent),
          message:
            data.message ??
            "Your account was created and requires email verification before signing in."
        });
        if (data.verificationEmailSent) {
          setResendCooldown(Number(data.cooldownSeconds ?? 60));
        }
        return;
      }

      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Unable to reach the server. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page flex min-h-screen items-center justify-center gap-10 px-4 py-8 text-tg-on-surface">
      <aside aria-hidden="true" className="auth-dining-card hidden lg:flex">
        <div className="dining-eyebrow"><span className="dining-dot" /> TWIGGY GENIE</div>
        <GenieBowl className="auth-bowl-art" />
        <div>
          <p className="auth-dining-title">A seat at the table.</p>
          <p className="mt-3 text-[15px] leading-6 text-[#dce8d8]">Your next favorite bite is just around the corner.</p>
        </div>
      </aside>

      {/* Right Auth Form Column */}
      <main className="auth-form-column flex w-full flex-col items-center justify-center py-4 sm:py-8 lg:max-w-[500px]">
        <div className="flex w-full max-w-[460px] flex-col gap-5">
          <div className="flex flex-col items-center gap-3 text-center">
            <Link href="/" aria-label="Twiggy Genie home" className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-tg-primary to-tg-primary-container text-white shadow-card">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </Link>
            <div>
              <h1 className="font-headline text-[26px] font-extrabold leading-[31px] tracking-[-0.025em] text-tg-on-surface">
                {isSignup ? "Create your Twiggy Genie account" : "Welcome back to Twiggy Genie"}
              </h1>
              <p className="mt-1 text-[13px] leading-5 text-tg-on-surface-variant">
                {isSignup
                  ? "Set up your account and initial dietary safety preferences in one step."
                  : "Log in to access your dietary safety profile, saved cart, and live orders."}
              </p>
            </div>
          </div>
          <div className="dining-form-card rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-6 shadow-panel sm:p-8">
          {verificationState ? (
            <div className="flex flex-col gap-4">
              <span
                className={`inline-flex h-12 w-12 items-center justify-center rounded-full ${
                  verificationState.verificationEmailSent
                    ? "bg-tg-secondary-container text-tg-on-secondary-container"
                    : "bg-tg-warning-container text-tg-on-warning-container"
                }`}
              >
                {verificationState.verificationEmailSent ? (
                  <MailCheck className="h-6 w-6" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-6 w-6" aria-hidden="true" />
                )}
              </span>

              <div>
                <h1 className="font-headline text-[24px] font-bold leading-[30px] text-tg-on-surface">
                  {verificationState.verificationEmailSent
                    ? "Check your email to verify"
                    : "Account created — verification unavailable"}
                </h1>
                <p className="mt-2 text-[13px] leading-[19px] text-tg-on-surface-variant">
                  {verificationState.message}
                </p>
                <p className="mt-2 rounded-lg bg-tg-surface-low px-3 py-2 font-mono text-[12px] text-tg-on-surface">
                  {verificationState.email}
                </p>
              </div>

              {resendFeedback && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[12px] font-medium ${
                    resendFeedback.kind === "sent"
                      ? "border-tg-secondary bg-tg-secondary-container text-tg-on-secondary-container"
                      : resendFeedback.kind === "unavailable"
                        ? "border-tg-warning bg-tg-warning-container text-tg-on-warning-container"
                        : "border-tg-error bg-tg-error-container text-tg-on-error-container"
                  }`}
                >
                  {resendFeedback.kind === "sent" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{resendFeedback.text}</span>
                </div>
              )}

              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={resending || resendCooldown > 0}
                  onClick={() => void handleResend(verificationState.email)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-tg-outline-variant bg-tg-surface-low px-5 py-2.5 text-[13px] font-semibold text-tg-on-surface transition-colors hover:border-tg-primary disabled:opacity-50"
                >
                  {resending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {resendCooldown > 0
                      ? `Resend available in ${resendCooldown}s`
                      : "Resend verification email"}
                  </span>
                </button>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center rounded-full bg-tg-primary px-5 py-2.5 text-[13px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container"
                >
                  Go to Sign in
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-tg-secondary-container px-2.5 py-1 text-[11px] font-semibold text-tg-on-secondary-container">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Secure customer accounts • HttpOnly sessions</span>
                </span>
                <h2 className="mt-3 font-headline text-[22px] font-bold leading-[28px] tracking-[-0.2px] text-tg-on-surface">
                  {isSignup ? "Your account details" : "Sign in to continue"}
                </h2>
                <p className="mt-1 text-[13px] leading-[19px] text-tg-on-surface-variant">
                  {isSignup
                    ? verificationRequired
                      ? "New accounts require email verification before sign-in or ordering."
                      : "Create an account and start ordering right away. Your account data is saved securely."
                    : "Access your saved safety preferences, active cart, and order history."}
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className={`mb-4 flex flex-col gap-2 rounded-lg border px-3.5 py-2.5 text-[13px] font-medium ${
                    errorCode === "EMAIL_NOT_VERIFIED"
                      ? "border-tg-warning bg-tg-warning-container text-tg-on-warning-container"
                      : "border-tg-error bg-tg-error-container text-tg-on-error-container"
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {errorCode === "EMAIL_NOT_VERIFIED" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{error}</span>
                  </div>
                  {errorCode === "EMAIL_NOT_VERIFIED" && email.trim() && (
                    <button
                      type="button"
                      disabled={resending || resendCooldown > 0}
                      onClick={() => void handleResend(email)}
                      className="w-fit rounded-full bg-tg-surface-lowest px-3 py-1 text-[12px] font-semibold text-tg-on-surface shadow-sm transition-colors hover:bg-tg-surface-low disabled:opacity-50"
                    >
                      {resendCooldown > 0
                        ? `Resend in ${resendCooldown}s`
                        : resending
                          ? "Sending…"
                          : "Resend verification email"}
                    </button>
                  )}
                </div>
              )}

              {resendFeedback && (
                <div
                  role="status"
                  className={`mb-4 flex items-start gap-2 rounded-lg border px-3 py-2.5 text-[12px] font-medium ${
                    resendFeedback.kind === "sent"
                      ? "border-tg-secondary bg-tg-secondary-container text-tg-on-secondary-container"
                      : resendFeedback.kind === "unavailable"
                        ? "border-tg-warning bg-tg-warning-container text-tg-on-warning-container"
                        : "border-tg-error bg-tg-error-container text-tg-on-error-container"
                  }`}
                >
                  <span>{resendFeedback.text}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                {isSignup && (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="auth-name"
                      className="text-[12px] font-semibold text-tg-on-surface"
                    >
                      Full name
                    </label>
                    <input
                      id="auth-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      minLength={2}
                      maxLength={80}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="How should Genie greet you?"
                      className="rounded-xl border border-tg-outline-variant bg-tg-surface-low px-3.5 py-2.5 text-[14px] text-tg-on-surface placeholder:text-tg-outline focus:border-tg-primary focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
                    />
                  </div>
                )}

                {isSignup && (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="auth-diet" className="text-[12px] font-semibold text-tg-on-surface">Dietary preference</label>
                      <select id="auth-diet" value={dietaryPreference} onChange={(e) => setDietaryPreference(e.target.value)} className="rounded-xl border border-tg-outline-variant bg-tg-surface-low px-3.5 py-2.5 text-[14px] text-tg-on-surface focus:border-tg-primary focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/20">
                        <option value="ANY">Any preference</option>
                        <option value="NON_VEG">Non-veg</option>
                        <option value="VEG">Veg</option>
                        <option value="VEGAN">Vegan</option>
                        <option value="JAIN">Jain</option>
                        <option value="EGGETARIAN">Eggetarian</option>
                      </select>
                      <label htmlFor="auth-budget" className="mt-3 block text-[12px] font-semibold text-tg-on-surface">Default budget (₹)</label>
                      <input id="auth-budget" name="defaultBudgetRupees" type="number" min={100} max={100000} value={defaultBudgetRupees} onChange={(e) => setDefaultBudgetRupees(Number(e.target.value))} className="mt-1 w-full rounded-xl border border-tg-outline-variant bg-tg-surface-low px-3.5 py-2.5 text-[14px] text-tg-on-surface" />
                    </div>
                    <fieldset className="rounded-xl border border-tg-outline-variant bg-tg-surface-low p-3.5">
                      <legend className="px-1 text-[12px] font-semibold text-tg-on-surface">Block common allergens <span className="font-normal text-tg-on-surface-variant">(optional)</span></legend>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                        {[["peanut", "Peanuts"], ["tree_nut", "Tree nuts"], ["dairy", "Dairy"], ["shellfish", "Shellfish"]].map(([value, label]) => (
                          <label key={value} className="flex items-center gap-2 text-[13px] text-tg-on-surface-variant">
                            <input type="checkbox" checked={allergens.includes(value)} onChange={(e) => setAllergens((current) => e.target.checked ? [...current, value] : current.filter((item) => item !== value))} className="h-4 w-4 rounded border-tg-outline-variant text-tg-primary focus:ring-tg-primary" />
                            {label}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </>
                )}

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-email"
                    className="text-[12px] font-semibold text-tg-on-surface"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="rounded-xl border border-tg-outline-variant bg-tg-surface-low px-3.5 py-2.5 text-[14px] text-tg-on-surface placeholder:text-tg-outline focus:border-tg-primary focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="auth-password" className="text-[12px] font-semibold text-tg-on-surface">Password</label>
                  <div className="relative">
                    <input id="auth-password" name="password" type={showPassword ? "text" : "password"} autoComplete={isSignup ? "new-password" : "current-password"} required minLength={isSignup ? 8 : 1} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isSignup ? "At least 8 characters" : "Enter your password"} className="w-full rounded-xl border border-tg-outline-variant bg-tg-surface-low py-2.5 pl-3.5 pr-12 text-[14px] text-tg-on-surface placeholder:text-tg-outline focus:border-tg-primary focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/20" />
                    <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-2 inline-flex w-9 items-center justify-center rounded-full text-tg-on-surface-variant hover:bg-tg-surface-high">
                      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                </div>

                {isSignup ? (
                  <div className="mt-2 flex items-start gap-2.5 rounded-xl bg-tg-secondary-container p-3 text-[12px] leading-[17px] text-tg-on-secondary-container">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Genie checks your dietary preferences and blocked allergens, previews each order, and asks for extra confirmation above ₹2,000.</span>
                  </div>
                ) : (
                  <div className="mt-2 flex items-start gap-2.5 rounded-xl bg-tg-secondary-container p-3 text-[12px] leading-[17px] text-tg-on-secondary-container">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Your dietary preferences and allergen blocks load automatically when you sign in.</span>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  aria-busy={submitting}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-tg-primary px-5 py-3 text-[14px] font-semibold text-tg-on-primary shadow-sm transition-colors hover:bg-tg-primary-container disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {submitting
                      ? isSignup
                        ? "Creating account…"
                        : "Signing in…"
                      : isSignup
                        ? "Create account & start"
                        : "Sign in"}
                  </span>
                </button>
              </form>

              <p className="mt-5 text-center text-[13px] text-tg-on-surface-variant">
                {isSignup ? "Already have an account? " : "New to Twiggy Genie? "}
                <Link
                  href={isSignup ? "/login" : "/signup"}
                  className="font-semibold text-tg-primary underline-offset-2 hover:underline"
                >
                  {isSignup ? "Sign in" : "Create an account"}
                </Link>
              </p>

              <div
                role="note"
                className="mt-5 flex items-start gap-2 rounded-lg border border-tg-outline-variant bg-tg-surface-low p-3 text-[11px] leading-[16px] text-tg-on-surface-variant"
              >
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isSignup && verificationRequired
                    ? <>You’ll verify your email before signing in. Passwords are stored as salted scrypt hashes.</>
                    : <>Passwords are stored as salted scrypt hashes. Your customer data is saved to PostgreSQL.</>}
                </span>
              </div>
            </>
          )}
          </div>
        </div>
      </main>
    </div>
  );
}
