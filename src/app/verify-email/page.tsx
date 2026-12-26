"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Loader2, MailCheck, Sparkles } from "lucide-react";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const sig = searchParams.get("sig") ?? undefined;

  const [status, setStatus] = useState<"ready" | "verifying" | "verified" | "error">(
    token ? "ready" : "error"
  );
  const [message, setMessage] = useState<string>(
    token
      ? "Click below to verify your email address and activate your Twiggy Genie account."
      : "No verification token was found in this link."
  );

  const [resendEmail, setResendEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  const handleVerify = async () => {
    if (!token || status === "verifying") return;
    setStatus("verifying");
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, sig })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setMessage(
          data?.error?.message ?? "This verification link is invalid or has expired."
        );
        return;
      }
      setStatus("verified");
      setMessage(data.message ?? "Your email is verified. You can now sign in.");
    } catch {
      setStatus("error");
      setMessage("Unable to reach the server. Please try again.");
    }
  };

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim() || resending) return;
    setResending(true);
    setResendMsg(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: resendEmail.trim().toLowerCase() })
      });
      const data = await res.json().catch(() => ({}));
      setResendMsg(data?.message ?? data?.error?.message ?? "Could not resend email.");
    } catch {
      setResendMsg("Unable to reach the server.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-6 shadow-panel sm:p-8">
      <span
        className={`inline-flex h-12 w-12 items-center justify-center rounded-full ${
          status === "verified"
            ? "bg-tg-secondary-container text-tg-on-secondary-container"
            : status === "error"
              ? "bg-tg-error-container text-tg-on-error-container"
              : "bg-tg-primary-soft text-tg-primary"
        }`}
      >
        {status === "verified" ? (
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        ) : status === "error" ? (
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        ) : (
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        )}
      </span>

      <h1 className="mt-4 font-headline text-[24px] font-bold text-tg-on-surface">
        {status === "verified"
          ? "Email verified"
          : status === "error"
            ? "Verification failed"
            : "Verify your email"}
      </h1>
      <p className="mt-2 text-[14px] leading-[20px] text-tg-on-surface-variant">
        {message}
      </p>

      <div className="mt-6 flex flex-col gap-3">
        {(status === "ready" || status === "verifying") && (
          <button
            type="button"
            disabled={status === "verifying"}
            onClick={() => void handleVerify()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-tg-primary px-5 py-3 text-[14px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container disabled:opacity-60"
          >
            {status === "verifying" && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{status === "verifying" ? "Verifying…" : "Verify my email"}</span>
          </button>
        )}

        {status === "verified" && (
          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-full bg-tg-primary px-5 py-3 text-[14px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container"
          >
            Continue to Sign in
          </Link>
        )}

        {status === "error" && (
          <form onSubmit={handleResend} className="space-y-2.5 border-t border-tg-outline-variant pt-4">
            <label
              htmlFor="resend-email"
              className="block text-[12px] font-semibold text-tg-on-surface"
            >
              Need a fresh verification link?
            </label>
            <div className="flex gap-2">
              <input
                id="resend-email"
                type="email"
                required
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                placeholder="you@example.com"
                className="flex-1 rounded-full border border-tg-outline-variant bg-tg-surface-low px-3.5 py-2 text-[13px] focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
              />
              <button
                type="submit"
                disabled={resending}
                className="rounded-full bg-tg-inverse-surface px-4 py-2 text-[12px] font-semibold text-tg-inverse-on-surface hover:opacity-90 disabled:opacity-50"
              >
                {resending ? "Sending…" : "Resend"}
              </button>
            </div>
            {resendMsg && (
              <p className="text-[12px] text-tg-on-surface-variant">{resendMsg}</p>
            )}
            <Link
              href="/login"
              className="block pt-1 text-center text-[13px] font-semibold text-tg-primary hover:underline"
            >
              Back to Sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="auth-page flex min-h-screen text-tg-on-surface">
      <aside aria-hidden="true" className="hidden">
        <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-30" />
        <span aria-hidden="true" className="genie-hero-orbit" />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 rounded-xl">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-citrus-200 backdrop-blur-sm">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-headline text-[22px] font-bold tracking-[-0.02em] text-white">
              Twiggy Genie
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-citrus-200">
            One-time verification
          </span>
          <h1 className="font-headline text-[38px] font-extrabold leading-[1.08] tracking-[-0.03em] text-white">
            Confirm your email to protect your account.
          </h1>
          <p className="text-[15px] leading-[24px] text-emerald-50/85">
            Verification links are signed, single-use, and expire automatically. Your order history and safety profile remain private to your login.
          </p>
        </div>

        <div className="relative z-10 border-t border-white/15 pt-4 text-[12px] text-emerald-100/75">
          Twiggy Genie · Account security
        </div>
      </aside>

      <div className="app-chat-canvas flex min-h-screen w-full flex-col">
        <header className="border-b border-tg-outline-variant bg-white/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-2.5 rounded-xl">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-tg-primary to-tg-primary-container text-white shadow-sm">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-headline text-[20px] font-bold tracking-[-0.02em] text-tg-on-surface">
                Twiggy Genie
              </span>
            </Link>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center px-4 py-12">
          <Suspense
            fallback={
              <div className="flex items-center justify-center gap-2 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-8 text-sm text-tg-on-surface-variant shadow-card">
                <Loader2 className="h-4 w-4 animate-spin text-tg-primary" aria-hidden="true" />
                <span>Loading verification page…</span>
              </div>
            }
          >
            <VerifyEmailInner />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
