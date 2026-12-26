"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Loader2,
  LogOut,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  MessageSquareText,
  ShoppingBag,
  Store
} from "lucide-react";
import { OrderTracker } from "@/components/OrderTracker";
import {
  formatDietLabel,
  formatShortName,
  type OrderDTO,
  type UserProfile
} from "@/components/ui-utils";

export default function OrderHistoryPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [sessions, setSessions] = useState<Array<{ id: string; title: string; updatedAt: string; messageCount: number; latestMessage: { role: string; content: string; createdAt: string } | null }>>([]);
  const [historyTab, setHistoryTab] = useState<"orders" | "genie">("orders");
  const [statusFilter, setStatusFilter] = useState<"all" | "DELIVERED" | "CANCELLED">("all");
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((text: string) => {
    setToast(text);
    setTimeout(() => setToast((curr) => (curr === text ? null : curr)), 4000);
  }, []);

  const loadSessionAndOrders = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const sessionRes = await fetch("/api/auth/session", {
        credentials: "same-origin",
        cache: "no-store"
      });
      const sessionData = await sessionRes.json();
      if (!sessionData.authenticated || !sessionData.user) {
        setProfile(null);
        setOrders([]);
        return;
      }

      setProfile(sessionData.user);
      const ordersRes = await fetch("/api/orders", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!ordersRes.ok) {
        const err = await ordersRes.json().catch(() => ({}));
        setError(err?.error?.message ?? "Could not load your order history.");
        return;
      }
      const ordersData = await ordersRes.json();
      setOrders(ordersData.orders ?? []);

      const sessionsRes = await fetch("/api/genie/sessions", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (sessionsRes.ok) {
        const sessionsData = await sessionsRes.json();
        setSessions(sessionsData.sessions ?? []);
      }
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void loadSessionAndOrders();
  }, [loadSessionAndOrders]);

  const handleOrderUpdated = useCallback((updated: OrderDTO) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  const handleAdvance = async (orderId: string) => {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: "POST",
      credentials: "same-origin"
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      showToast(err?.error?.message ?? "Could not advance order status.");
      return;
    }
    handleOrderUpdated(await res.json());
  };

  const handleCancel = async (orderId: string) => {
    const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Cancelled from Order History page" })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(data?.error?.message ?? "Unable to cancel order.");
      return;
    }
    handleOrderUpdated(data);
    showToast(`Order ${data.orderNumber} cancelled`);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin"
    });
    setProfile(null);
    setOrders([]);
    router.push("/login");
    router.refresh();
  };

  const activeOrderCount = orders.filter(
    (order) => order.status !== "DELIVERED" && order.status !== "CANCELLED"
  ).length;
  const deliveredCount = orders.filter((order) => order.status === "DELIVERED").length;

  return (
    <div className="app-chat-canvas flex min-h-screen flex-col bg-tg-surface text-tg-on-surface">
      <header className="sticky top-0 z-30 border-b border-tg-outline-variant bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-3 rounded-xl">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-tg-primary to-tg-primary-container text-white shadow-sm">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-left leading-none">
                <span className="block font-headline text-[20px] font-bold tracking-[-0.02em] text-tg-on-surface">
                  Twiggy Genie
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-[0.12em] text-tg-secondary sm:block">
                  Safety-first dining
                </span>
              </span>
            </Link>
          </div>

          <nav aria-label="Primary" className="hidden items-center gap-1 rounded-full border border-tg-outline-variant bg-tg-surface-low p-1 md:flex">
            <Link href="/" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-tg-on-surface-variant transition-colors hover:bg-white hover:text-tg-on-surface"><Sparkles className="h-4 w-4" aria-hidden="true" />Genie</Link>
            <Link href="/?tab=browse" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-tg-on-surface-variant transition-colors hover:bg-white hover:text-tg-on-surface"><Store className="h-4 w-4" aria-hidden="true" />Browse</Link>
            <Link href="/orders" aria-current="page" className="inline-flex items-center gap-1.5 rounded-full bg-tg-primary px-4 py-2 text-[13px] font-semibold text-white shadow-sm"><ReceiptText className="h-4 w-4" aria-hidden="true" />Orders</Link>
            <Link href="/?tab=cart" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold text-tg-on-surface-variant transition-colors hover:bg-white hover:text-tg-on-surface"><ShoppingBag className="h-4 w-4" aria-hidden="true" />Cart</Link>
          </nav>

          {profile ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-tg-outline-variant bg-tg-surface-low py-1.5 pl-2 pr-3.5">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-tg-secondary-container text-tg-on-secondary-container">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span className="max-w-[160px] truncate text-[12px] font-semibold text-tg-on-surface">
                  {formatShortName(profile.name, profile.externalId)} •{" "}
                  {formatDietLabel(profile.dietaryPreference)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Log out"
                className="inline-flex items-center gap-1.5 rounded-full border border-tg-outline-variant bg-white px-3.5 py-2 text-[12px] font-semibold text-tg-on-surface transition-colors hover:border-tg-error hover:bg-tg-error-container hover:text-tg-on-error-container"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Log out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-full border border-tg-outline-variant bg-tg-surface-low px-4 py-2 text-[13px] font-semibold text-tg-on-surface hover:border-tg-primary hover:bg-white"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-full bg-tg-primary px-4 py-2 text-[13px] font-semibold text-tg-on-primary hover:bg-tg-primary-container"
              >
                Create account
              </Link>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1">
        {checking ? (
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-20 text-sm text-tg-on-surface-variant">
            <Loader2 className="h-4 w-4 animate-spin text-tg-primary" aria-hidden="true" />
            <span>Loading your account order history…</span>
          </div>
        ) : !profile ? (
          <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-tg-primary-soft text-tg-primary">
              <ReceiptText className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="font-headline text-[26px] font-bold text-tg-on-surface">
              Sign in to view your order history
            </h1>
            <p className="text-[14px] leading-[20px] text-tg-on-surface-variant">
              Orders, receipts, and live kitchen timelines are strictly private to each customer account.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/login"
                className="rounded-full bg-tg-primary px-6 py-2.5 text-[14px] font-semibold text-tg-on-primary hover:bg-tg-primary-container"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-full border border-tg-outline-variant bg-tg-surface-lowest px-6 py-2.5 text-[14px] font-semibold text-tg-on-surface hover:border-tg-primary"
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mx-auto mt-4 max-w-7xl px-4 md:px-6"
              >
                <div className="rounded-xl border border-tg-error bg-tg-error-container px-4 py-3 text-[13px] font-medium text-tg-on-error-container">
                  {error}
                </div>
              </div>
            )}
            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:pb-12 lg:px-8">
              <section className="editorial-banner relative isolate overflow-hidden rounded-[28px] p-6 text-white shadow-elevated sm:p-8">
                <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-25" />
                <span aria-hidden="true" className="genie-hero-orbit" />
                <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                  <div className="flex max-w-2xl flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-citrus-200 backdrop-blur-sm">
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Private to {profile.email ?? formatShortName(profile.name, profile.externalId)}
                      </span>
                      <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-100">
                        {activeOrderCount} active
                      </span>
                    </div>
                    <h1 className="font-headline text-[32px] font-extrabold leading-[1.06] tracking-[-0.03em] text-white md:text-[42px]">
                      Your orders &amp; sessions
                    </h1>
                    <p className="text-[14px] leading-[21px] text-emerald-50/85">
                      Inspect live kitchen progress, itemized receipts, delivery addresses, event history, and past Genie conversations.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:min-w-[400px]">
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                      <span className="block font-headline text-[24px] font-bold leading-none tabular-nums text-white">{orders.length}</span>
                      <span className="mt-1 block text-[11px] text-emerald-100/80">Total orders</span>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                      <span className="block font-headline text-[24px] font-bold leading-none tabular-nums text-citrus-200">{activeOrderCount}</span>
                      <span className="mt-1 block text-[11px] text-emerald-100/80">Active</span>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                      <span className="block font-headline text-[24px] font-bold leading-none tabular-nums text-emerald-200">{deliveredCount}</span>
                      <span className="mt-1 block text-[11px] text-emerald-100/80">Delivered</span>
                    </div>
                    <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
                      <span className="block font-headline text-[24px] font-bold leading-none tabular-nums text-white">{sessions.length}</span>
                      <span className="mt-1 block text-[11px] text-emerald-100/80">Genie chats</span>
                    </div>
                  </div>
                </div>
              </section>

              <div className="flex flex-col gap-3 rounded-2xl border border-tg-outline-variant bg-white p-3 shadow-card sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <div className="inline-flex w-fit items-center gap-1 rounded-full bg-tg-surface-low p-1" role="tablist" aria-label="History type">
                  <button type="button" role="tab" aria-selected={historyTab === "orders"} onClick={() => setHistoryTab("orders")} className={`rounded-full px-4 py-2 text-[12px] font-semibold transition-colors ${historyTab === "orders" ? "bg-tg-primary text-white shadow-sm" : "text-tg-on-surface-variant hover:text-tg-on-surface"}`}>Past orders <span className="ml-1 font-mono opacity-80">{orders.length}</span></button>
                  <button type="button" role="tab" aria-selected={historyTab === "genie"} onClick={() => setHistoryTab("genie")} className={`rounded-full px-4 py-2 text-[12px] font-semibold transition-colors ${historyTab === "genie" ? "bg-tg-primary text-white shadow-sm" : "text-tg-on-surface-variant hover:text-tg-on-surface"}`}>Genie sessions <span className="ml-1 font-mono opacity-80">{sessions.length}</span></button>
                </div>
                {historyTab === "orders" && (
                  <div className="flex flex-wrap gap-2" aria-label="Filter orders">
                    {([["all", "All"], ["DELIVERED", "Delivered"], ["CANCELLED", "Cancelled"]] as const).map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={statusFilter === value} onClick={() => setStatusFilter(value)} className={`rounded-full px-3.5 py-1.5 text-[12px] font-semibold transition-colors ${statusFilter === value ? "border border-tg-primary bg-tg-primary-soft text-tg-on-primary-soft" : "border border-tg-outline-variant bg-tg-surface-low text-tg-on-surface hover:border-tg-primary hover:bg-white"}`}>{label}</button>
                    ))}
                  </div>
                )}
              </div>
              {historyTab === "orders" ? (
                <OrderTracker
                  orders={orders.filter((order) => statusFilter === "all" || order.status === statusFilter)}
                  onOrderUpdated={handleOrderUpdated}
                  onAdvance={handleAdvance}
                  onCancel={handleCancel}
                  onExplore={() => router.push("/")}
                  accountEmail={profile.email ?? undefined}
                  embedded
                />
              ) : sessions.length ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {sessions.map((session) => (
                    <article key={session.id} className="flex h-full flex-col justify-between gap-4 rounded-[22px] border border-tg-outline-variant bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:border-tg-primary hover:shadow-elevated">
                      <div className="flex flex-col gap-3">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-tg-secondary-container px-2.5 py-1 font-mono text-[11px] font-semibold text-tg-on-secondary-container"><MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />{session.messageCount} msgs</span>
                          <time className="text-[11px] font-medium text-tg-on-surface-variant">{new Date(session.updatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time>
                        </div>
                        <h2 className="font-headline text-[19px] font-bold leading-snug text-tg-on-surface">{session.title}</h2>
                        {session.latestMessage && <p className="line-clamp-3 text-[13px] leading-5 text-tg-on-surface-variant">{session.latestMessage.content}</p>}
                      </div>
                      <Link href={`/?session=${encodeURIComponent(session.id)}`} className="inline-flex w-fit items-center gap-1.5 rounded-full bg-tg-primary px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-tg-primary-container"><Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Resume in Genie</Link>
                    </article>
                  ))}
                </div>
              ) : (
                <section className="grid grid-cols-1 gap-6 rounded-[24px] border border-tg-outline-variant bg-white p-8 shadow-card md:grid-cols-12 md:items-center">
                  <div className="space-y-3 md:col-span-8">
                    <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-tg-primary-soft text-tg-primary">
                      <MessageSquareText className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h2 className="font-headline text-[24px] font-bold text-tg-on-surface">No Genie sessions yet</h2>
                    <p className="max-w-xl text-[14px] leading-6 text-tg-on-surface-variant">Start a conversation with Genie to search kitchens, verify allergen safety, and revisit your chat transcripts here.</p>
                  </div>
                  <div className="flex md:col-span-4 md:justify-end">
                    <Link href="/" className="rounded-full bg-tg-primary px-6 py-3 text-[13px] font-semibold text-white shadow-sm hover:bg-tg-primary-container">Start a conversation</Link>
                  </div>
                </section>
              )}
            </div>
          </>
        )}
      </main>

      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-2.5 bottom-2.5 z-40 mx-auto grid max-w-xl grid-cols-4 gap-1 rounded-[22px] border border-tg-outline-variant bg-white/95 p-1.5 shadow-elevated backdrop-blur-md md:hidden"
      >
        <Link href="/" className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1.5 text-tg-on-surface-variant transition-colors hover:bg-tg-surface-low hover:text-tg-primary">
          <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-none">Genie</span>
        </Link>
        <Link href="/?tab=browse" className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1.5 text-tg-on-surface-variant transition-colors hover:bg-tg-surface-low hover:text-tg-primary">
          <Store className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-none">Browse</span>
        </Link>
        <Link href="/orders" aria-current="page" className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[16px] bg-tg-primary px-1 py-1.5 text-white shadow-sm">
          <ReceiptText className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-none">Orders</span>
        </Link>
        <Link href="/?tab=cart" className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1.5 text-tg-on-surface-variant transition-colors hover:bg-tg-surface-low hover:text-tg-primary">
          <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-none">Cart</span>
        </Link>
      </nav>

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-50 rounded-xl bg-tg-secondary px-4 py-3 text-[12px] font-semibold text-tg-on-secondary shadow-elevated"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
