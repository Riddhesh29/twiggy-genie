"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Leaf,
  Loader2,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store
} from "lucide-react";
import { ToolTraceDrawer } from "./ToolTraceDrawer";
import { GenieBowl } from "./GenieBowl";
import { GeniePicks } from "./GeniePicks";
import {
  formatDietLabel,
  formatShortName,
  formatTimeShort,
  type CartDTO,
  type ChatMsg,
  type OrderPreviewDTO,
  type PendingConfirmation,
  type UserProfile
} from "./ui-utils";

interface ChatPanelProps {
  messages: ChatMsg[];
  streamingMessage: ChatMsg | null;
  loading: boolean;
  plannerMode: "deterministic" | "llm";
  profile: UserProfile | null;
  cart: CartDTO | null;
  pendingConfirmation: PendingConfirmation | null;
  orderPreview: OrderPreviewDTO | null;
  previewBusy: boolean;
  onSend: (text: string) => Promise<void>;
  onReset: () => void;
  onPreviewOrder: () => Promise<void>;
  onConfirmOrder: (confirmationId: string, highValueConfirmed: boolean) => Promise<void>;
  onCancelPreview: () => Promise<void>;
  onAddSuggestion: (id:string) => Promise<void>;
  onOpenBrowse: () => void;
  onOpenCart: () => void;
  onOpenOrders: () => void;
}

const STARTER_PROMPTS = [
  { label: "Suggest a mild vegetarian dinner under ₹300", icon: Sparkles },
  { label: "Find my usual dishes", icon: RotateCcw },
  { label: "Find veg South Indian rated above 4.5", icon: Sparkles },
  { label: "Find biryani under 35 minutes", icon: Clock },
  { label: "Order me biryani", icon: ShoppingBag },
  { label: "Show menu of Midnight Chai & Bites", icon: Store }
];

/**
 * Lightweight safe Markdown-like renderer (bold + inline code + newlines).
 * Never uses dangerouslySetInnerHTML so untrusted catalog strings are always escaped.
 */
function SafeFormattedText({ content }: { content: string }) {
  const lines = content.split("\n");
  return (
    <div className="space-y-1 text-[14px] leading-[20px]">
      {lines.map((line, lineIdx) => {
        const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
        return (
          <p key={lineIdx} className={line.trim() === "" ? "h-1" : ""}>
            {parts.map((part, i) => {
              if (part.startsWith("**") && part.endsWith("**")) {
                return (
                  <strong key={i} className="font-semibold text-tg-on-surface">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              if (part.startsWith("`") && part.endsWith("`")) {
                return (
                  <code
                    key={i}
                    className="rounded bg-tg-surface-container px-1 py-0.5 font-mono text-[12px] text-tg-on-surface"
                  >
                    {part.slice(1, -1)}
                  </code>
                );
              }
              return <span key={i}>{part}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

export function ChatPanel({
  messages,
  streamingMessage,
  loading,
  profile,
  cart,
  pendingConfirmation,
  orderPreview,
  previewBusy,
  onSend,
  onReset,
  onPreviewOrder,
  onConfirmOrder,
  onCancelPreview,
  onAddSuggestion,
  onOpenBrowse,
  onOpenCart,
  onOpenOrders
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [hvChecked, setHvChecked] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeConfirmationId =
    orderPreview?.confirmationId ?? pendingConfirmation?.confirmationId ?? null;
  const activeRequiresHighValue =
    orderPreview?.requiresHighValueReconfirm ??
    pendingConfirmation?.requiresHighValueReconfirm ??
    false;
  const activeTotalFormatted =
    orderPreview?.totalFormatted ?? pendingConfirmation?.totalFormatted ?? cart?.totalFormatted ?? "";
  const activeRestaurantName =
    orderPreview?.restaurant.name ?? pendingConfirmation?.restaurantName ?? cart?.restaurant?.name ?? "";

  useEffect(() => {
    setHvChecked(false);
  }, [activeConfirmationId, activeRequiresHighValue]);

  useEffect(() => {
    if (messages.length === 0 && !loading) return;
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, streamingMessage?.content, streamingMessage?.toolTraces?.length]);

  const submit = async (value?: string) => {
    const trimmed = (value ?? input).trim();
    if (!trimmed || loading) return;
    setInput("");
    await onSend(trimmed);
  };

  const firstName = formatShortName(profile?.name, profile?.externalId).split(" ")[0];
  const dietLabel = formatDietLabel(profile?.dietaryPreference);
  const allergenSummary =
    profile && profile.allergens.length > 0
      ? `${profile.allergens.map((a) => a.replace("_", " ")).join(", ")}-free`
      : "no blocked allergens";

  const hasPreview = Boolean(activeConfirmationId);
  const visibleMessages = streamingMessage ? [...messages, streamingMessage] : messages;
  const confirmDisabled = previewBusy || loading || (activeRequiresHighValue && !hvChecked);

  return (
    <div className="app-chat-canvas mx-auto grid min-h-[calc(100dvh-64px)] w-full max-w-[1440px] grid-cols-1 items-start gap-5 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:pb-12 lg:grid-cols-12 lg:gap-6 lg:px-8">
      {/* Left/Main Conversation Column */}
      <section className="flex flex-col gap-5 lg:col-span-8">
        <article className="genie-welcome relative isolate overflow-hidden rounded-[30px] shadow-elevated">
          <div className="genie-welcome-content">
            <div className="min-w-0">
              <span className="dining-eyebrow"><span className="dining-dot" /> THE GENIE TABLE</span>
              <h1 className="dining-title mt-4 text-[32px] font-extrabold leading-[1.05] tracking-[-0.045em] text-[#fff8e9] sm:text-[43px]">
                What’s cooking{profile ? `, ${firstName}` : ""}?
              </h1>
              <p className="mt-3 max-w-md text-[14px] leading-[22px] text-[#dce8d8] sm:text-[15px]">
                Tell Genie what you’re hungry for. We’ll find a good bite that fits your taste and dietary profile.
              </p>
            </div>
            <GenieBowl className="genie-bowl-art" />
          </div>
          <div className="genie-welcome-footer">
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> {dietLabel} · {allergenSummary}</span>
            {messages.length > 0 ? (
              <button type="button" onClick={onReset} className="welcome-reset"><RotateCcw className="h-3.5 w-3.5" /> New chat</button>
            ) : <span className="welcome-caption">A little help with lunch</span>}
          </div>
        </article>

        {messages.length === 0 && !loading && (
          <section aria-labelledby="starter-title" className="starter-section">
            <div className="mb-3 flex items-end justify-between gap-2">
              <div>
                <span className="section-kicker">ON THE MENU</span>
                <h2 id="starter-title" className="mt-1 font-headline text-[23px] font-bold tracking-[-0.035em] text-tg-on-surface">Try a starter</h2>
              </div>
              <span className="hidden text-[12px] text-tg-on-surface-variant sm:block">Tap to ask Genie</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {STARTER_PROMPTS.map(({ label, icon: Icon }) => (
                <button key={label} type="button" disabled={loading} onClick={() => void submit(label)} className="starter-card group">
                  <span className="starter-icon"><Icon className="h-[19px] w-[19px]" aria-hidden="true" /></span>
                  <span className="flex-1 text-[13px] font-semibold leading-[19px]">{label}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-tg-outline transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}

        {messages.length === 0 && <GeniePicks onAdd={onAddSuggestion} />}
        {/* Conversation Thread */}
        <div className="flex flex-col gap-5" aria-live="polite">
          {visibleMessages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? "justify-end" : "items-start gap-3"}`}
              >
                {!isUser && (
                  <span className="mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-tg-primary to-tg-primary-container text-white shadow-sm">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                  </span>
                )}

                <div
                  className={`flex min-w-0 flex-col gap-2.5 ${
                    isUser ? "max-w-xl items-end" : "flex-1 items-start"
                  }`}
                >
                  {!isUser && msg.toolTraces && msg.toolTraces.length > 0 && (
                    <div className="w-full">
                      <ToolTraceDrawer traces={msg.toolTraces} />
                    </div>
                  )}

                  <div
                    className={
                      isUser
                        ? "rounded-2xl rounded-br-md bg-tg-inverse-surface px-5 py-3.5 text-white shadow-card"
                        : "w-full rounded-2xl rounded-tl-md border border-tg-outline-variant bg-tg-surface-lowest p-5 text-tg-on-surface shadow-card"
                    }
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap text-[14px] leading-[20px]">
                        {msg.content}
                      </p>
                    ) : (
                      <SafeFormattedText content={msg.content} />
                    )}

                    {!isUser &&
                      msg.clarificationOptions &&
                      msg.clarificationOptions.length > 0 && (
                        <div className="mt-4 flex flex-col gap-2 border-t border-tg-outline-variant pt-3">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-on-surface-variant">
                            Clarify your preference
                          </span>
                          <div className="flex flex-wrap gap-2">
                            {msg.clarificationOptions.map((opt, idx) => (
                              <button
                                key={`${opt.label}-${idx}`}
                                type="button"
                                disabled={loading}
                                onClick={() => void submit(opt.prompt)}
                                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition-colors duration-state-change disabled:opacity-50 ${
                                  idx === 0
                                    ? "border-tg-primary bg-tg-primary-soft text-tg-on-primary-soft hover:bg-tg-primary hover:text-tg-on-primary"
                                    : "border-tg-outline-variant bg-tg-surface-low text-tg-on-surface hover:border-tg-primary"
                                }`}
                              >
                                {idx === 0 && (
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{opt.label}</span>
                                {opt.meta && (
                                  <span className="font-mono text-[11px] opacity-80">
                                    ({opt.meta})
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                  </div>

                  <span className="px-1 font-mono text-[10px] text-tg-outline">
                    {formatTimeShort(msg.createdAt)}
                  </span>
                </div>
              </div>
            );
          })}

          {loading && (
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-tg-primary-soft text-tg-primary">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              </span>
              <div className="rounded-2xl rounded-tl-md border border-tg-outline-variant bg-tg-surface-lowest px-4 py-3 text-[13px] text-tg-on-surface-variant shadow-card">
                Checking menus, safety constraints, and MCP tools…
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Message Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="dining-composer sticky bottom-[88px] z-20 flex items-center gap-2 rounded-[22px] border border-tg-outline-variant bg-tg-surface-lowest p-2 shadow-elevated transition focus-within:border-tg-primary focus-within:ring-4 focus-within:ring-tg-primary-soft md:bottom-4"
        >
          <label htmlFor="composer-input" className="sr-only">
            Ask Twiggy Genie
          </label>
          <input
            ref={inputRef}
            id="composer-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tell me what sounds good… e.g. a cozy veg dinner under ₹500"
            className="min-w-0 flex-1 rounded-2xl border border-transparent bg-tg-surface-low px-4 py-3.5 text-[14px] text-tg-on-surface placeholder:text-tg-on-surface-variant/70 transition focus:border-tg-outline-variant focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/15"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-tg-primary px-5 py-3 text-[13px] font-semibold text-white transition duration-150 hover:bg-tg-primary-container disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>Send</span>
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      {/* Right Column: Real Order Preview & Safety Rail */}
      <aside className="dining-rail flex flex-col gap-4 lg:sticky lg:top-20 lg:col-span-4">
        {hasPreview ? (
          <article className="flex flex-col gap-4 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-5 shadow-card">
            <header className="flex items-start justify-between gap-3 border-b border-tg-outline-variant pb-3">
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-primary">
                  Order Preview Ready
                </span>
                <h2 className="mt-0.5 truncate font-headline text-[20px] font-semibold leading-[26px] text-tg-on-surface">
                  {activeRestaurantName}
                </h2>
                <p className="mt-0.5 truncate font-mono text-[12px] text-tg-on-surface-variant">
                  ID: {activeConfirmationId}
                </p>
              </div>
              <span
                role="status"
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-tg-secondary-container px-2.5 py-1 text-[11px] font-semibold text-tg-on-secondary-container"
              >
                <Leaf className="h-3 w-3" aria-hidden="true" />
                <span>Safety checked</span>
              </span>
            </header>

            <div className="flex flex-col gap-2.5">
              {(orderPreview?.items ?? cart?.items ?? []).map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold text-tg-on-surface">
                      {item.quantity} × {item.name}
                    </span>
                    <span className="text-[12px] text-tg-on-surface-variant">
                      {item.isVeg ? "Veg" : "Non-Veg"}
                      {item.allergens.length > 0
                        ? ` • ${item.allergens.join(", ")}`
                        : " • No listed allergens"}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[13px] font-medium tabular-nums text-tg-on-surface">
                    {item.lineTotalFormatted}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-tg-outline-variant pt-3">
              {(orderPreview || cart) && (
                <div className="flex items-center justify-between text-[12px] text-tg-on-surface-variant">
                  <span>Subtotal + Delivery &amp; GST</span>
                  <span className="font-mono tabular-nums">
                    {orderPreview?.subtotalFormatted ?? cart?.subtotalFormatted} +{" "}
                    {orderPreview?.deliveryFeeFormatted ?? cart?.deliveryFeeFormatted} /{" "}
                    {orderPreview?.taxFormatted ?? cart?.taxFormatted}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[16px] font-semibold text-tg-on-surface">Grand Total</span>
                <span className="font-headline text-[24px] font-semibold tabular-nums text-tg-on-surface">
                  {activeTotalFormatted}
                </span>
              </div>
            </div>

            {/* High-Value Reconfirmation Banner (> ₹2,000) */}
            {activeRequiresHighValue && (
              <div className="flex flex-col gap-3 rounded-lg border border-tg-warning bg-tg-warning-container p-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="h-4 w-4 shrink-0 text-tg-on-warning-container"
                    aria-hidden="true"
                  />
                  <div className="flex flex-col gap-1">
                    <span className="text-[13px] font-semibold text-tg-on-warning-container">
                      High-value order check (&gt; ₹2,000)
                    </span>
                    <p className="text-[12px] leading-[17px] text-tg-on-warning-container">
                      Orders above ₹2,000 require an explicit reconfirmation before placement.
                    </p>
                  </div>
                </div>
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={hvChecked}
                    onChange={(e) => setHvChecked(e.target.checked)}
                    className="h-4 w-4 rounded border-tg-warning text-tg-primary focus:ring-tg-primary"
                  />
                  <span className="text-[12px] font-semibold text-tg-on-warning-container">
                    I reconfirm placing this {activeTotalFormatted} order
                  </span>
                </label>
              </div>
            )}

            <footer className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={previewBusy || loading}
                onClick={() => void onCancelPreview()}
                className="flex-1 rounded-full border border-tg-outline-variant bg-tg-surface-low px-4 py-2.5 text-[14px] font-semibold text-tg-on-surface transition-colors hover:bg-tg-surface-high disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmDisabled}
                onClick={() =>
                  void onConfirmOrder(activeConfirmationId!, activeRequiresHighValue && hvChecked)
                }
                className="flex-1 rounded-full bg-tg-primary px-4 py-2.5 text-[14px] font-semibold text-tg-on-primary shadow-sm transition-colors hover:bg-tg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                {previewBusy ? "Placing…" : "Confirm order"}
              </button>
            </footer>
          </article>
        ) : cart && !cart.isEmpty ? (
          <article className="flex flex-col gap-4 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-5 shadow-card">
            <header className="flex items-start justify-between gap-3 border-b border-tg-outline-variant pb-3">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-on-surface-variant">
                  Active Cart
                </span>
                <h2 className="mt-0.5 truncate font-headline text-[20px] font-semibold text-tg-on-surface">
                  {cart.restaurant?.name}
                </h2>
                {cart.eta && (
                  <>
                    <p className="mt-0.5 text-[12px] text-tg-on-surface-variant">
                      Estimated ETA ~{cart.eta.etaMinutes} min • {cart.itemCount} item{cart.itemCount === 1 ? "" : "s"}
                    </p>
                    <p className="mt-1 text-[11px] leading-[16px] text-tg-on-surface-variant">
                      Prep + distance estimate; live traffic and courier GPS are not connected.
                    </p>
                  </>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  cart.restaurant?.isOpen
                    ? "bg-tg-secondary-container text-tg-on-secondary-container"
                    : "bg-tg-error-container text-tg-on-error-container"
                }`}
              >
                {cart.restaurant?.isOpen ? "Open" : "Closed"}
              </span>
            </header>

            <div className="flex flex-col gap-2">
              {cart.items.slice(0, 4).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate text-tg-on-surface">
                    {item.quantity} × {item.name}
                  </span>
                  <span className="shrink-0 font-mono font-medium tabular-nums text-tg-on-surface">
                    {item.lineTotalFormatted}
                  </span>
                </div>
              ))}
              {cart.items.length > 4 && (
                <span className="text-[12px] text-tg-on-surface-variant">
                  +{cart.items.length - 4} more item(s) in Cart
                </span>
              )}
            </div>

            {cart.requiresHighValueReconfirm && (
              <div className="flex items-start gap-2 rounded-lg border border-tg-warning bg-tg-warning-container p-3 text-[12px] text-tg-on-warning-container">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  Exceeds {cart.highValueThresholdFormatted}: extra reconfirmation required after preview.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between border-t border-tg-outline-variant pt-3">
              <span className="text-[14px] font-semibold text-tg-on-surface">Estimated Total</span>
              <span className="font-headline text-[22px] font-semibold tabular-nums text-tg-on-surface">
                {cart.totalFormatted}
              </span>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onOpenCart}
                className="flex-1 rounded-full border border-tg-outline-variant bg-tg-surface-low px-4 py-2.5 text-[13px] font-semibold text-tg-on-surface transition-colors hover:bg-tg-surface-high"
              >
                Edit cart
              </button>
              <button
                type="button"
                disabled={previewBusy || !cart.restaurant?.isOpen}
                onClick={() => void onPreviewOrder()}
                className="flex-1 rounded-full bg-tg-primary px-4 py-2.5 text-[13px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container disabled:opacity-50"
              >
                {previewBusy ? "Checking…" : "Preview order"}
              </button>
            </div>
          </article>
        ) : (
          <article className="flex flex-col items-center gap-3 rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-6 text-center shadow-card">
            <span className="relative inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-tg-primary-soft text-tg-primary">
              <span aria-hidden="true" className="absolute inset-1.5 rounded-xl border border-brand-200/70" />
              <ShoppingBag className="relative h-7 w-7" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-tg-primary">
              Order preview
            </span>
            <h2 className="font-headline text-[21px] font-bold tracking-[-0.02em] text-tg-on-surface">
              No active preview yet
            </h2>
            <p className="max-w-sm text-[13px] leading-[19px] text-tg-on-surface-variant">
              Ask Genie to build a meal or explore curated menus. You’ll review every item and total right here before placing anything.
            </p>
            <div className="mt-1 flex w-full gap-2.5">
              <button
                type="button"
                onClick={onOpenBrowse}
                className="flex-1 rounded-full border border-tg-outline-variant bg-tg-surface-low px-4 py-2.5 text-[13px] font-semibold text-tg-on-surface transition hover:border-tg-primary hover:bg-tg-surface-lowest"
              >
                Browse
              </button>
              <button
                type="button"
                onClick={onOpenOrders}
                className="flex-1 rounded-full bg-tg-primary px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-tg-primary-container"
              >
                Orders
              </button>
            </div>
          </article>
        )}

        {/* Persistent Safety Snapshot Card */}
        <article className="rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest p-5 shadow-card">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-tg-secondary">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Active safety profile
            </span>
            <span className="rounded-full bg-tg-secondary-container px-2.5 py-0.5 text-[11px] font-semibold text-tg-on-secondary-container">
              {dietLabel}
            </span>
          </div>
          <dl className="mt-3.5 space-y-2.5 text-[13px]">
            <div className="flex items-start justify-between gap-3 rounded-xl bg-tg-surface p-3">
              <dt className="text-tg-on-surface-variant">Blocked allergens</dt>
              <dd className="text-right font-semibold text-tg-on-surface">
                {profile && profile.allergens.length > 0
                  ? profile.allergens.map((a) => a.replace("_", " ")).join(", ")
                  : "None set"}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-3 rounded-xl bg-tg-surface p-3">
              <dt className="shrink-0 text-tg-on-surface-variant">Deliver to</dt>
              <dd className="truncate text-right font-medium text-tg-on-surface">
                {profile?.defaultAddress ?? "Saved address"}
              </dd>
            </div>
          </dl>
        </article>

        {/* Compact Ordering Safeguards Guide */}
        <article className="rounded-[24px] border border-tg-outline-variant bg-tg-surface-low/80 p-5">
          <h3 className="font-headline text-[15px] font-bold text-tg-on-surface">
            Before any order is placed
          </h3>
          <ol className="mt-3 space-y-2.5 text-[12px] leading-[17px] text-tg-on-surface-variant">
            <li className="flex items-start gap-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-tg-surface-lowest font-mono text-[10px] font-bold text-tg-primary shadow-sm">
                1
              </span>
              <span>Structured menu rules check diet, allergens, and open hours.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-tg-surface-lowest font-mono text-[10px] font-bold text-tg-primary shadow-sm">
                2
              </span>
              <span>Preview creates an expiring confirmation ID tied to your account.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-citrus-100 font-mono text-[10px] font-bold text-citrus-800 shadow-sm">
                3
              </span>
              <span>Totals above ₹2,000 require an extra reconfirmation step.</span>
            </li>
          </ol>
        </article>
      </aside>
    </div>
  );
}
