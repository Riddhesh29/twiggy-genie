"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { DeliveryRating } from "./DeliveryRating";
import { OrderExtras } from "./ExperienceControls";
import { ArrowUpRight, FastForward, Package, Radio, Store, XCircle } from "lucide-react";
import {
  formatStatusLabel,
  formatTimeShort,
  type OrderDTO
} from "./ui-utils";

interface OrderTrackerProps {
  orders: OrderDTO[];
  onOrderUpdated: (order: OrderDTO) => void;
  onAdvance: (orderId: string) => Promise<void>;
  onCancel: (orderId: string) => Promise<void>;
  onExplore: () => void;
  showFullPageLink?: boolean;
  accountEmail?: string;
  embedded?: boolean;
}

const STEPS = [
  { key: "PLACED", label: "Placed" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "On the way" },
  { key: "DELIVERED", label: "Delivered" }
];

function statusPillClasses(status: string): string {
  switch (status) {
    case "DELIVERED":
      return "bg-tg-secondary-container text-tg-on-secondary-container";
    case "CANCELLED":
      return "bg-tg-error-container text-tg-on-error-container";
    default:
      return "bg-tg-primary-soft text-tg-on-primary-soft";
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return formatTimeShort(iso);
  }
}

export function OrderTracker({
  orders,
  onOrderUpdated,
  onAdvance,
  onCancel,
  onExplore,
  showFullPageLink = false,
  accountEmail,
  embedded = false
}: OrderTrackerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);

  const activeOrder =
    orders.find((o) => o.id === selectedId) ?? orders[0] ?? null;
  const activeOrderId = activeOrder?.id ?? null;
  const activeOrderStatus = activeOrder?.status ?? null;

  useEffect(() => {
    if (!activeOrderId) return;
    if (
      activeOrderStatus === "DELIVERED" ||
      activeOrderStatus === "CANCELLED"
    ) {
      setSseConnected(false);
      return;
    }

    // Same-origin EventSource sends the HttpOnly tg_session cookie automatically.
    const url = `/api/orders/${encodeURIComponent(activeOrderId)}/stream`;
    const es = new EventSource(url, { withCredentials: true });

    es.onopen = () => setSseConnected(true);
    es.addEventListener("order", (evt) => {
      try {
        const updated = JSON.parse((evt as MessageEvent).data) as OrderDTO;
        onOrderUpdated(updated);
      } catch {
        // Ignore malformed frame
      }
    });
    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [activeOrderId, activeOrderStatus, onOrderUpdated]);

  const currentIdx = STEPS.findIndex((s) => s.key === activeOrder?.status);

  return (
    <div className={embedded ? "flex w-full flex-col gap-5" : "app-chat-canvas mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:pb-12 lg:px-8"}>
      {!embedded && (
        <section className="editorial-banner relative isolate overflow-hidden rounded-[28px] p-6 text-white shadow-elevated sm:p-8">
          <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-25" />
          <span aria-hidden="true" className="genie-hero-orbit" />
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="dining-title text-[30px] font-bold leading-[1.08] text-white md:text-[38px]">
                Your orders
              </h1>
              <p className="mt-1 text-[14px] text-emerald-50/85">
                {accountEmail
                  ? `Showing orders strictly for ${accountEmail}. `
                  : "Showing orders strictly for your signed-in account. "}
                Select an order to inspect items, totals, and event history.
              </p>
            </div>
            {showFullPageLink && (
              <Link
                href="/orders"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-[12px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                <span>Open Order History page</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>
      )}

      {orders.length === 0 ? (
        <section className="grid grid-cols-1 items-center gap-6 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-8 shadow-card md:grid-cols-12 md:p-10">
          <div className="flex flex-col gap-3 md:col-span-7">
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-tg-primary-soft text-tg-primary">
              <Package className="h-7 w-7" aria-hidden="true" />
            </span>
            <h2 className="font-headline text-[26px] font-bold tracking-[-0.02em] text-tg-on-surface">
              No matching orders yet
            </h2>
            <p className="max-w-lg text-[14px] leading-[22px] text-tg-on-surface-variant">
              Orders you preview and confirm will appear here with itemized receipts, live status updates, and event history.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={onExplore}
                className="rounded-full bg-tg-primary px-6 py-2.5 text-[14px] font-semibold text-tg-on-primary shadow-sm transition-colors hover:bg-tg-primary-container"
              >
                Explore restaurants
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-2xl bg-tg-surface-low p-5 md:col-span-5">
            <div className="rounded-xl bg-tg-surface-lowest p-3.5 shadow-sm">
              <span className="block font-headline text-[14px] font-bold text-tg-on-surface">Live SSE tracking</span>
              <span className="text-[12px] text-tg-on-surface-variant">Active orders stream status updates directly to this page.</span>
            </div>
            <div className="rounded-xl bg-tg-surface-lowest p-3.5 shadow-sm">
              <span className="block font-headline text-[14px] font-bold text-tg-on-surface">Private account receipts</span>
              <span className="text-[12px] text-tg-on-surface-variant">Every total, confirmation ID, and cancellation stays scoped to your login.</span>
            </div>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Column: Order Cards */}
          <section aria-label="Order list" className="flex flex-col gap-3.5 lg:col-span-5">
            {orders.map((o) => {
              const isSelected = activeOrder?.id === o.id;
              const itemsPreview = o.items
                .map((i) => `${i.quantity} × ${i.name}`)
                .join(", ");
              return (
                <div
                  key={o.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(o.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedId(o.id);
                    }
                  }}
                  aria-pressed={isSelected}
                  className={`flex cursor-pointer flex-col gap-3 rounded-xl bg-tg-surface-lowest p-5 shadow-card transition duration-150 hover:-translate-y-px hover:shadow-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tg-primary ${
                    isSelected
                      ? "border-2 border-tg-primary"
                      : "border border-tg-outline-variant hover:border-tg-primary"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[12px] font-medium text-tg-on-surface-variant">
                        {o.orderNumber}
                      </span>
                      <div className="mt-0.5 flex items-center gap-3">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-tg-primary-soft text-tg-primary">
                          <Store className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h2 className="truncate font-headline text-[20px] font-semibold leading-[26px] text-tg-on-surface">
                          {o.restaurant.name}
                        </h2>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusPillClasses(
                        o.status
                      )}`}
                    >
                      {formatStatusLabel(o.status)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-[12px] text-tg-on-surface-variant">
                    {itemsPreview}
                  </p>
                  <div className="flex items-center justify-between border-t border-tg-outline-variant pt-2.5">
                    <span className="text-[12px] tabular-nums text-tg-on-surface-variant">
                      {o.status === "DELIVERED" || o.status === "CANCELLED"
                        ? formatDateTime(o.placedAt)
                        : `ETA ${o.etaRemainingMinutes} mins • ${formatTimeShort(o.placedAt)}`}
                    </span>
                    <span className="font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                      {o.totalFormatted}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Right Column: Selected Order Detail View */}
          {activeOrder && (
            <section
              aria-label="Selected order details"
              className="flex flex-col gap-6 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-5 shadow-card md:p-6 lg:sticky lg:top-20 lg:col-span-7"
            >
              <header className="flex flex-wrap items-start justify-between gap-4 border-b border-tg-outline-variant pb-4">
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[12px] font-medium text-tg-on-surface-variant">
                      {activeOrder.orderNumber}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClasses(
                        activeOrder.status
                      )}`}
                    >
                      {formatStatusLabel(activeOrder.status)}
                    </span>
                    {sseConnected && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-tg-secondary-container px-2 py-0.5 text-[10px] font-semibold text-tg-on-secondary-container">
                        <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                        LIVE SSE
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-tg-primary-soft to-tg-secondary-container text-tg-primary">
                      <Store className="h-6 w-6" aria-hidden="true" />
                    </span>
                    <h2 className="font-headline text-[24px] font-semibold leading-[30px] text-tg-on-surface">
                      {activeOrder.restaurant.name}
                    </h2>
                  </div>
                  <span className="text-[12px] text-tg-on-surface-variant">
                    Placed {formatDateTime(activeOrder.placedAt)}
                  </span>
                  {activeOrder.highValueConfirmed && (
                    <span className="text-[12px] font-medium text-tg-on-warning-container">
                      High-value (&gt; ₹2,000) order verified
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeOrder.status !== "DELIVERED" &&
                    activeOrder.status !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => void onAdvance(activeOrder.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-tg-primary px-4 py-2 text-[12px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container"
                      >
                        <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Advance status</span>
                      </button>
                    )}
                  {activeOrder.canCancel && (
                    <button
                      type="button"
                      onClick={() => void onCancel(activeOrder.id)}
                      className="rounded-full bg-tg-error-container px-4 py-2 text-[12px] font-semibold text-tg-on-error-container transition-colors hover:bg-tg-error hover:text-tg-on-error"
                    >
                      Cancel order
                    </button>
                  )}
                </div>
              </header>

              {activeOrder.status !== "DELIVERED" && activeOrder.status !== "CANCELLED" && (
                <div className="rounded-xl bg-tg-surface-low p-3 text-sm">
                  <strong>Estimated arrival · {activeOrder.etaRemainingMinutes} min</strong>
                  <p className="text-xs text-tg-on-surface-variant">Status updates stream automatically. Arrival is an estimate and courier GPS is unavailable.</p>
                </div>
              )}
              {/* Progress Timeline */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[16px] font-semibold text-tg-on-surface">
                    Order Progress
                  </h3>
                  <span className="text-[12px] font-medium text-tg-on-surface-variant">
                    {activeOrder.statusDescription}
                  </span>
                </div>

                {activeOrder.status === "CANCELLED" ? (
                  <div className="flex items-center gap-2 rounded-lg border border-tg-error bg-tg-error-container px-4 py-3 text-[13px] font-semibold text-tg-on-error-container">
                    <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Order cancelled — {activeOrder.statusDescription}</span>
                  </div>
                ) : (
                  <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {STEPS.map((step, idx) => {
                      const isDone = currentIdx > idx || activeOrder.status === "DELIVERED";
                      const isCurrent = currentIdx === idx && activeOrder.status !== "DELIVERED";
                      return (
                        <li key={step.key} className="flex flex-col gap-1.5">
                          <div
                            className={`h-2 rounded-full transition-colors ${
                              isDone
                                ? "bg-tg-secondary"
                                : isCurrent
                                  ? "bg-tg-primary"
                                  : "bg-tg-surface-highest"
                            }`}
                          />
                          <span
                            className={`text-[12px] font-semibold ${
                              isDone
                                ? "text-tg-secondary"
                                : isCurrent
                                  ? "text-tg-primary"
                                  : "text-tg-outline"
                            }`}
                          >
                            {step.label}
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>

              {activeOrder.scheduledFor && <p className="text-sm">Scheduled delivery · {formatDateTime(activeOrder.scheduledFor)}</p>}
              {activeOrder.paymentMethod && <p className="text-sm">Payment · {activeOrder.paymentMethod.replace("_", " ")}</p>}
              {activeOrder.status === "DELIVERED" && <OrderExtras key={activeOrder.id} order={activeOrder} onUpdated={onOrderUpdated} />}
              {activeOrder.status === "DELIVERED" && (
                <DeliveryRating key={activeOrder.id} order={activeOrder} onUpdated={onOrderUpdated} />
              )}

              {/* Items, Bill Breakdown & Delivery Address */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-tg-outline-variant bg-tg-surface-low p-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-on-surface-variant">
                    Itemized Receipt
                  </span>
                  <div className="space-y-1 text-[13px] text-tg-on-surface">
                    {activeOrder.items.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-2">
                        <span>
                          {item.quantity} × {item.name}
                        </span>
                        <span className="font-mono text-[12px] tabular-nums">
                          {item.lineTotalFormatted}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-1 space-y-0.5 border-t border-tg-outline-variant pt-2 text-[12px] text-tg-on-surface-variant">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono tabular-nums">{activeOrder.subtotalFormatted}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Delivery</span>
                      <span className="font-mono tabular-nums">{activeOrder.deliveryFeeFormatted}</span>
                    </div>
                    {activeOrder.promoCode && <div className="flex justify-between"><span>Offer · {activeOrder.promoCode}</span><span>−{activeOrder.discountFormatted}</span></div>}
                    <div className="flex justify-between">
                      <span>GST (5%)</span>
                      <span className="font-mono tabular-nums">{activeOrder.taxFormatted}</span>
                    </div>
                  </div>
                  <div className="flex justify-between pt-1 font-mono text-[13px] font-semibold tabular-nums text-tg-on-surface">
                    <span>Total</span>
                    <span>{activeOrder.totalFormatted}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-on-surface-variant">
                    Delivery Address
                  </span>
                  <p className="text-[14px] leading-[20px] text-tg-on-surface">
                    {activeOrder.deliveryAddress}
                  </p>
                  <span className="font-mono text-[11px] text-tg-on-surface-variant">
                    Confirmation Ref: {activeOrder.confirmationId}
                  </span>
                </div>
              </div>

              {/* Event History */}
              <div className="flex flex-col gap-2.5">
                <h3 className="text-[16px] font-semibold text-tg-on-surface">
                  Event History
                </h3>
                <ul className="flex flex-col gap-2 text-[13px] text-tg-on-surface-variant">
                  {[...activeOrder.events].reverse().map((evt) => (
                    <li
                      key={evt.id}
                      className={`flex items-start justify-between gap-3 rounded-lg bg-tg-surface-low px-3.5 py-2.5 ${
                        evt.status === "CANCELLED" ? "text-tg-error" : ""
                      }`}
                    >
                      <span>{evt.message}</span>
                      <span className="shrink-0 font-mono text-[12px] tabular-nums">
                        {formatDateTime(evt.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
