"use client";

import { useEffect, useState } from "react";
import { CartNote, CheckoutControls, type CheckoutOptions } from "./ExperienceControls";
import { GenieBowl } from "./GenieBowl";
import Link from "next/link";
import {
  AlertTriangle,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UtensilsCrossed
} from "lucide-react";
import {
  formatDietLabel,
  type CartDTO,
  type OrderPreviewDTO,
  type PendingConfirmation,
  type UserProfile
} from "./ui-utils";

interface CartPanelProps {
  cart: CartDTO | null;
  profile: UserProfile | null;
  pendingConfirmation: PendingConfirmation | null;
  orderPreview: OrderPreviewDTO | null;
  busy: boolean;
  onBrowse: () => void;
  onAskGenie: () => void;
  onUpdateQty: (cartItemId: string, quantity: number) => Promise<void>;
  onClearCart: () => Promise<void>;
  onPreviewOrder: (options?: CheckoutOptions) => Promise<OrderPreviewDTO | null>;
  onOptionsChanged: () => void;
  onCartUpdated: (cart: CartDTO) => void;
  onConfirmOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<void>;
  onCancelPreview: () => Promise<void>;
}

export function CartPanel({
  cart,
  profile,
  pendingConfirmation,
  orderPreview,
  busy,
  onBrowse,
  onAskGenie,
  onUpdateQty,
  onClearCart,
  onPreviewOrder,
  onOptionsChanged,
  onCartUpdated,
  onConfirmOrder,
  onCancelPreview
}: CartPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [hvChecked, setHvChecked] = useState(false);
  const [options, setOptions] = useState<CheckoutOptions>({});

  const activePreviewId = orderPreview?.confirmationId ?? pendingConfirmation?.confirmationId ?? null;
  const activeRequiresHv =
    orderPreview?.requiresHighValueReconfirm ??
    pendingConfirmation?.requiresHighValueReconfirm ??
    false;
  const activeTotalFormatted =
    orderPreview?.totalFormatted ?? pendingConfirmation?.totalFormatted ?? cart?.totalFormatted ?? "";
  const activeRestaurantName =
    orderPreview?.restaurant.name ?? pendingConfirmation?.restaurantName ?? cart?.restaurant?.name ?? "";
  const activeAddress =
    orderPreview?.deliveryAddress ?? cart?.deliveryAddress ?? profile?.defaultAddress ?? "";

  useEffect(() => {
    setHvChecked(false);
  }, [activePreviewId, activeRequiresHv, modalOpen]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const isEmpty = !cart || cart.isEmpty;
  const dietLabel = formatDietLabel(profile?.dietaryPreference);
  const allergenText =
    profile && profile.allergens.length > 0
      ? `${profile.allergens.map((a) => a.replace("_", " ")).join(", ")}-safe`
      : "safety checked";

  const handleOpenPreview = async () => {
    const preview = await onPreviewOrder(options);
    if (preview) {
      setModalOpen(true);
    }
  };

  return (
    <div className="cart-page app-chat-canvas mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:pb-12 lg:px-8">
      <section className="cart-banner editorial-banner relative isolate overflow-hidden rounded-[28px] p-6 text-white shadow-elevated sm:p-8">
        <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-25" />
        <span aria-hidden="true" className="genie-hero-orbit" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            {!isEmpty && <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-citrus-200">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{dietLabel} · {allergenText}</span>
            </span>}
            {isEmpty && <span className="dining-eyebrow"><span className="dining-dot" /> YOUR ORDER</span>}
            <h1 className="dining-title mt-2.5 text-[32px] font-bold leading-[1.06] text-white md:text-[40px]">
              Your cart
            </h1>
            <p className="mt-1 text-[14px] text-emerald-50/85">
              {isEmpty ? "Your dinner plans start here." : "Review quantities, fees, and safety checks before generating a confirmation ID."}
            </p>
          </div>
          {!isEmpty && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void onClearCart()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-[12px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-tg-error hover:border-tg-error disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear cart</span>
            </button>
          )}
        </div>
      </section>

      {isEmpty ? (
        <div className="cart-empty-layout">
          <section className="cart-empty-card">
            <div className="cart-empty-copy">
              <span className="section-kicker">A FRESH START</span>
              <h2 className="dining-title">Nothing on the table yet.</h2>
              <p>Find a kitchen you love or let Genie help you choose your next bite.</p>
            </div>
            <div className="cart-empty-art"><GenieBowl className="cart-bowl-art" /></div>
            <div className="cart-empty-actions">
              <button type="button" onClick={onBrowse} className="cart-primary-action">Explore restaurants</button>
              <button type="button" onClick={onAskGenie} className="cart-secondary-action">
                <Sparkles className="h-4 w-4" aria-hidden="true" /> Ask Genie
              </button>
            </div>
          </section>
          <details className="cart-checkout-details" open>
            <summary>
              <span className="cart-checkout-icon"><ShieldCheck className="h-5 w-5" aria-hidden="true" /></span>
              <span><strong>Checkout details</strong><small>Three checks before you order</small></span>
            </summary>
            <ul>
              <li><strong>01 · Dietary check</strong><span>Diet and allergen preferences are checked before preview.</span></li>
              <li><strong>02 · Kitchen hours</strong><span>Only open kitchens can accept new orders.</span></li>
              <li><strong>03 · Your confirmation</strong><span>Orders above ₹2,000 need an extra confirmation.</span></li>
            </ul>
          </details>
          <Link href="/returns-refunds" className="cart-policy-link">Read returns &amp; refund policy →</Link>
        </div>
      ) : (
        <div className="cart-filled-layout grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Items List */}
          <section className="flex flex-col gap-5 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-6 shadow-card lg:col-span-8">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-tg-outline-variant pb-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-tg-primary-soft text-tg-primary">
                  <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-headline text-[20px] font-semibold leading-[26px] text-tg-on-surface">
                    {cart.restaurant?.name}
                  </h2>
                  <p className="text-[12px] tabular-nums text-tg-on-surface-variant">
                    {cart.restaurant?.neighborhood}
                    {cart.eta ? ` • Estimated ETA ~${cart.eta.etaMinutes} mins` : ""}
                    {!cart.restaurant?.isOpen ? " • Currently Closed" : ""}
                  </p>
                </div>
              </div>
              <span
                role="status"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  !cart.restaurant?.isOpen || cart.constraintWarnings.length > 0
                    ? "bg-tg-error-container text-tg-on-error-container"
                    : "bg-tg-secondary-container text-tg-on-secondary-container"
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {!cart.restaurant?.isOpen
                    ? "Restaurant closed"
                    : cart.constraintWarnings.length > 0
                      ? "Constraint warning"
                      : `${dietLabel} • ${allergenText}`}
                </span>
              </span>
            </header>

            {cart.constraintWarnings.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-tg-error bg-tg-error-container p-3 text-[12px] font-medium text-tg-on-error-container"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{cart.constraintWarnings.join(" ")}</span>
              </div>
            )}

            {cart.eta && (
              <p className="text-[11px] leading-[16px] text-tg-on-surface-variant">
                ETA estimate combines kitchen prep and distance-based travel from your saved location. Live traffic is not included.
              </p>
            )}

            <div className="flex flex-col divide-y divide-tg-outline-variant">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[16px] font-semibold text-tg-on-surface">
                      {item.name}
                    </span>
                    <span className="text-[12px] tabular-nums text-tg-on-surface-variant">
                      {item.isVeg ? "Veg" : "Non-Veg"} • {item.unitPriceFormatted} each
                      {item.allergens.length > 0
                        ? ` • Allergens: ${item.allergens.join(", ")}`
                        : ""}
                    </span>
                    {item.notes?.trim() && (
                      <p className="mt-1 max-w-prose break-words rounded-xl border border-tg-outline-variant bg-tg-surface-low px-3 py-2 text-[12px] leading-[18px] text-tg-on-surface-variant">
                        <span className="mr-1 font-semibold text-tg-on-surface">Your requests</span>
                        {item.notes.trim()}
                      </p>
                    )}
                    <CartNote id={item.id} notes={item.notes} onUpdated={onCartUpdated} />
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="inline-flex items-center rounded-full border border-tg-outline-variant bg-tg-surface-low">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onUpdateQty(item.id, item.quantity - 1)}
                        aria-label={`Decrease quantity of ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-tg-on-surface transition-colors hover:bg-tg-surface-high disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onUpdateQty(item.id, item.quantity + 1)}
                        aria-label={`Increase quantity of ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-tg-on-surface transition-colors hover:bg-tg-surface-high disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>
                    <span className="w-16 text-right font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                      {item.lineTotalFormatted}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="lg:col-span-8"><CheckoutControls address={profile?.defaultAddress ?? ""} onChange={next => { setOptions(next); onOptionsChanged(); }} /></div>
          {/* Bill Summary & Preview Order Action */}
          <aside className="flex flex-col gap-4 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-6 shadow-card lg:col-start-9 lg:row-start-1 lg:row-span-2 lg:sticky lg:top-20 lg:col-span-4">
            <h2 className="font-headline text-[20px] font-semibold text-tg-on-surface">
              Bill Summary
            </h2>

            <div className="flex flex-col gap-2.5 text-tg-on-surface-variant">
              <div className="flex items-center justify-between text-[14px]">
                <span>Item subtotal</span>
                <span className="font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                  {cart.subtotalFormatted}
                </span>
              </div>
              <div className="flex items-center justify-between text-[14px]">
                <span>
                  Delivery fee{cart.eta ? ` (${cart.eta.distanceKm} km)` : ""}
                </span>
                <span className="font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                  {cart.deliveryFeeFormatted}
                </span>
              </div>
              <div className="flex items-center justify-between text-[14px]">
                <span>GST (5%)</span>
                <span className="font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                  {cart.taxFormatted}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-tg-outline-variant pt-3">
              <span className="text-[16px] font-semibold text-tg-on-surface">
                Grand Total
              </span>
              <span className="font-headline text-[24px] font-semibold tabular-nums text-tg-on-surface">
                {cart.totalFormatted}
              </span>
            </div>

            {cart.requiresHighValueReconfirm ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-tg-warning bg-tg-warning-container p-3 text-[12px] text-tg-on-warning-container">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>
                  This total exceeds <strong>{cart.highValueThresholdFormatted}</strong>. Previewing will require an explicit high-value reconfirmation before placement.
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-2.5 rounded-lg bg-tg-secondary-container p-3">
                <Shield
                  className="h-4 w-4 shrink-0 text-tg-on-secondary-container"
                  aria-hidden="true"
                />
                <p className="text-[12px] leading-[18px] text-tg-on-secondary-container">
                  Previewing generates a real confirmation ID. Orders above ₹2,000 require an extra reconfirmation step.
                </p>
              </div>
            )}

            {activePreviewId && (
              <div className="rounded-lg border border-tg-outline-variant bg-tg-surface-low px-3 py-2 font-mono text-[12px] text-tg-on-surface-variant">
                Active ID:{" "}
                <strong className="text-tg-on-surface">{activePreviewId}</strong>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !cart.restaurant?.isOpen || cart.constraintWarnings.length > 0}
              onClick={() => void handleOpenPreview()}
              className="w-full rounded-full bg-tg-primary py-3 text-[14px] font-semibold text-tg-on-primary shadow-sm transition-colors duration-state-change hover:bg-tg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy
                ? "Please wait…"
                : "Preview order"}
            </button>
            <Link href="/returns-refunds" className="cart-policy-link">Returns &amp; refund policy →</Link>
          </aside>
        </div>
      )}

      {/* Order Preview Confirmation Modal (matching Stitch cart.html) */}
      {modalOpen && activePreviewId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-tg-inverse-surface/45 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="cp-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-6 text-tg-on-surface shadow-elevated">
            <header className="border-b border-tg-outline-variant pb-3">
              <span className="font-mono text-[12px] font-medium text-tg-on-surface-variant">
                {activePreviewId}
              </span>
              <h2
                id="cp-title"
                className="mt-0.5 font-headline text-[20px] font-semibold text-tg-on-surface"
              >
                Review &amp; Confirm Order
              </h2>
            </header>

            <div className="flex flex-col gap-3 py-4">
              <p className="text-[14px] leading-[20px] text-tg-on-surface-variant">
                Delivering to{" "}
                <strong className="font-semibold text-tg-on-surface">
                  {activeAddress}
                </strong>{" "}
                from{" "}
                <strong className="font-semibold text-tg-on-surface">
                  {activeRestaurantName}
                </strong>
                .
              </p>

              {orderPreview?.promoCode && <p>Offer {orderPreview.promoCode} · Saved {orderPreview.discountFormatted}</p>}
              {orderPreview?.scheduledFor && <p>Scheduled delivery · {new Date(orderPreview.scheduledFor).toLocaleString("en-IN")}</p>}
              {orderPreview?.paymentMethod && <p>Payment · {orderPreview.paymentMethod.replace("_", " ")}</p>}
              <div className="flex items-center justify-between rounded-lg bg-tg-surface-low p-3">
                <span className="text-[15px] font-semibold text-tg-on-surface">
                  Order Total
                </span>
                <span className="font-headline text-[24px] font-semibold tabular-nums text-tg-on-surface">
                  {activeTotalFormatted}
                </span>
              </div>

              {activeRequiresHv && (
                <div className="flex flex-col gap-2 rounded-lg border border-tg-warning bg-tg-warning-container p-3">
                  <span className="text-[12px] font-semibold text-tg-on-warning-container">
                    High-value reconfirmation (&gt; ₹2,000)
                  </span>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={hvChecked}
                      onChange={(e) => setHvChecked(e.target.checked)}
                      className="h-4 w-4 rounded border-tg-warning text-tg-primary focus:ring-tg-primary"
                    />
                    <span className="text-[12px] text-tg-on-warning-container">
                      I confirm placing this high-value order ({activeTotalFormatted})
                    </span>
                  </label>
                </div>
              )}
            </div>

            <footer className="flex items-center justify-end gap-3 border-t border-tg-outline-variant pt-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setModalOpen(false);
                  void onCancelPreview();
                }}
                className="rounded-full bg-tg-surface-low px-4 py-2 text-[14px] font-semibold text-tg-on-surface hover:bg-tg-surface-high"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || (activeRequiresHv && !hvChecked)}
                onClick={async () => {
                  await onConfirmOrder(activePreviewId, activeRequiresHv && hvChecked);
                  setModalOpen(false);
                }}
                className="rounded-full bg-tg-primary px-5 py-2 text-[14px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Placing…" : "Confirm & place order"}
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
