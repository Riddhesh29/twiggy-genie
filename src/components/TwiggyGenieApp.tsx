"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Info,
  Loader2,
  LogOut,
  ReceiptText,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store
} from "lucide-react";
import { CartPanel } from "./CartPanel";
import { GenieBowl } from "./GenieBowl";
import { DiningMark } from "./DiningMark";
import { ChatPanel } from "./ChatPanel";
import { OrderTracker } from "./OrderTracker";
import { ProfileModal } from "./ProfileModal";
import { RestaurantBrowser } from "./RestaurantBrowser";
import type { RestaurantScope } from "@/lib/nearby";
import {
  formatDietLabel,
  formatShortName,
  type CartDTO,
  type ChatMsg,
  type DietaryPreference,
  type MenuItemDTO,
  type OrderDTO,
  type OrderPreviewDTO,
  type PendingConfirmation,
  type RestaurantItem,
  type UserProfile
} from "./ui-utils";

type TabKey = "chat" | "browse" | "orders" | "cart";

interface GenieChatResponse {
  sessionId: string;
  message: ChatMsg;
  pendingConfirmation: PendingConfirmation | null;
  plannerMode: "deterministic" | "llm";
  cart: CartDTO;
  orders: OrderDTO[];
}

export function TwiggyGenieApp() {
  const [authChecking, setAuthChecking] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("chat");
  const [profileOpen, setProfileOpen] = useState(false);

  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [streamingMessage, setStreamingMessage] = useState<ChatMsg | null>(null);
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingConfirmation | null>(null);
  const [orderPreview, setOrderPreview] = useState<OrderPreviewDTO | null>(null);
  const [plannerMode, setPlannerMode] = useState<"deterministic" | "llm">(
    "deterministic"
  );

  const [cart, setCart] = useState<CartDTO | null>(null);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const lastLiveOrderStatus = useRef<Record<string, string>>({});
  const [restaurants, setRestaurants] = useState<RestaurantItem[]>([]);

  const [chatLoading, setChatLoading] = useState(false);
  const [browseLoading, setBrowseLoading] = useState(false);
  const [browseScope, setBrowseScope] = useState<RestaurantScope>("nearby");
  const [favorites, setFavorites] = useState<{ owner: string; ids: string[] }>({ owner: "", ids: [] });
  const browseRequest = useRef(0);
  const [cartBusy, setCartBusy] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    text: string;
    actionLabel?: string;
    actionTab?: TabKey;
  } | null>(null);

  const showToast = useCallback(
    (text: string, options?: { actionLabel?: string; actionTab?: TabKey }) => {
      setToast({ text, ...options });
      setTimeout(
        () => setToast((curr) => (curr?.text === text ? null : curr)),
        4500
      );
    },
    []
  );

  const apiFetch = useCallback(async (url: string, init: RequestInit = {}) => {
    return fetch(url, {
      ...init,
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {})
      }
    });
  }, []);

  const hydrateWorkspace = useCallback(async () => {
    const [profileRes, cartRes, restRes, ordersRes, healthRes] = await Promise.all([
      apiFetch("/api/profile"),
      apiFetch("/api/cart"),
      apiFetch("/api/restaurants?nearby=true"),
      apiFetch("/api/orders"),
      fetch("/api/health")
    ]);

    if (profileRes.status === 401) {
      setProfile(null);
      return;
    }

    if (profileRes.ok) {
      const data = await profileRes.json();
      setProfile(data.user);
    }
    if (cartRes.ok) setCart(await cartRes.json());
    if (restRes.ok) {
      setBrowseScope("nearby");
      const data = await restRes.json();
      setRestaurants(data.restaurants ?? []);
    }
    if (ordersRes.ok) {
      const data = await ordersRes.json();
      setOrders(data.orders ?? []);
    }
    if (healthRes.ok) {
      const data = await healthRes.json();
      if (data.plannerMode === "llm" || data.plannerMode === "deterministic") {
        setPlannerMode(data.plannerMode);
      }
    }
  }, [apiFetch]);

  const checkSession = useCallback(async () => {
    setAuthChecking(true);
    setBootError(null);
    try {
      const res = await fetch("/api/auth/session", {
        credentials: "same-origin",
        cache: "no-store"
      });
      if (!res.ok) {
        setProfile(null);
        return;
      }
      const data = await res.json();
      if (!data.authenticated || !data.user) {
        setProfile(null);
        return;
      }
      setProfile(data.user);
      await hydrateWorkspace();
      const requestedTab = new URLSearchParams(window.location.search).get("tab");
      if (requestedTab === "browse" || requestedTab === "cart") {
        setActiveTab(requestedTab);
      }
      const requestedSession = new URLSearchParams(window.location.search).get("session");
      if (requestedSession) {
        const sessionRes = await apiFetch(`/api/genie/sessions/${encodeURIComponent(requestedSession)}`);
        if (sessionRes.ok) {
          const session = await sessionRes.json();
          setSessionId(session.id);
          setMessages(session.messages ?? []);
          setActiveTab("chat");
        }
      }
    } catch {
      setBootError("Could not connect to the Twiggy Genie server.");
    } finally {
      setAuthChecking(false);
    }
  }, [apiFetch, hydrateWorkspace]);

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  const profileId = profile?.id ?? "";
  useEffect(() => {
    if (!profileId) {
      setFavorites({ owner: "", ids: [] });
      return;
    }
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(`twiggy:favorites:${profileId}`) ?? "[]");
      const ids = Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
      setFavorites({ owner: profileId, ids: [...new Set(ids)] });
    } catch {
      setFavorites({ owner: profileId, ids: [] });
    }
  }, [profileId]);

  const toggleFavorite = (id: string) => {
    if (!profileId) return;
    const current = favorites.owner === profileId ? favorites.ids : [];
    const ids = current.includes(id) ? current.filter((value) => value !== id) : [...current, id];
    setFavorites({ owner: profileId, ids });
    try {
      window.localStorage.setItem(`twiggy:favorites:${profileId}`, JSON.stringify(ids));
    } catch {
      showToast("Favorites could not be saved on this device.");
    }
  };

  const activeTrackedOrderId = orders.find(
    (order) => order.status !== "DELIVERED" && order.status !== "CANCELLED"
  )?.id;

  useEffect(() => {
    if (!activeTrackedOrderId) return;
    const source = new EventSource(`/api/orders/${encodeURIComponent(activeTrackedOrderId)}/stream`);
    source.addEventListener("order", (event) => {
      const updated = JSON.parse((event as MessageEvent).data) as OrderDTO;
      const previousStatus = lastLiveOrderStatus.current[updated.id];
      lastLiveOrderStatus.current[updated.id] = updated.status;
      setOrders((current) => current.map((order) => order.id === updated.id ? updated : order));
      if (previousStatus && previousStatus !== updated.status) {
        setMessages((current) => {
          const id = `live-order-${updated.id}-${updated.status}`;
          if (current.some((message) => message.id === id)) return current;
          return [...current, {
            id,
            role: "assistant",
            content: `🔔 Live order update — **${updated.orderNumber}** is now **${updated.status}**. ${updated.statusDescription}${updated.status !== "DELIVERED" ? ` ETA: about ${updated.etaRemainingMinutes} min.` : ""}`,
            createdAt: new Date().toISOString()
          }];
        });
      }
      if (updated.status === "DELIVERED" || updated.status === "CANCELLED") source.close();
    });
    source.onerror = () => {
      // EventSource reconnects automatically for transient network failures.
    };
    return () => source.close();
  }, [activeTrackedOrderId]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin"
    });
    setProfile(null);
    setCart(null);
    setOrders([]);
    setRestaurants([]);
    setSessionId(undefined);
    setMessages([]);
    setPendingConfirmation(null);
    setOrderPreview(null);
    setActiveTab("chat");
  };

  const handleSendChat = async (text: string) => {
    if (!profile) return;
    const optimistic: ChatMsg = {
      id: `local-${Date.now()}`,
      role: "user",
      content: text,
      createdAt: new Date().toISOString()
    };
    setMessages((prev) => [...prev, optimistic]);
    setChatLoading(true);
    try {
      const res = await apiFetch("/api/genie/chat", {
        method: "POST",
        headers: { Accept: "text/event-stream" },
        body: JSON.stringify({ sessionId, message: text })
      });
      if (res.status === 401) {
        setProfile(null);
        showToast("Your session expired. Please sign in again.");
        return;
      }
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data?.error?.message ?? "Chat request failed.");
      }
      let data: GenieChatResponse | null = null;
      if (res.headers.get("content-type")?.includes("text/event-stream") && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";
        const streamId = `stream-${optimistic.id}`;
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let boundary = buffer.indexOf("\n\n");
          while (boundary >= 0) {
            const block = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            let payload = "";
            for (const line of block.split("\n")) {
              if (line.startsWith("event: ")) currentEvent = line.slice(7);
              else if (line.startsWith("data: ")) payload += line.slice(6);
            }
            if (payload) {
              const eventData = JSON.parse(payload);
              if (currentEvent === "progress") {
                setStreamingMessage({ id: streamId, role: "assistant", content: eventData.message, toolTraces: [], createdAt: new Date().toISOString() });
              } else if (currentEvent === "trace") {
                setStreamingMessage((previous) => previous ? { ...previous, toolTraces: [...(previous.toolTraces ?? []), eventData] } : previous);
              } else if (currentEvent === "token") {
                setStreamingMessage((previous) => previous ? { ...previous, content: previous.content === "Planning your request…" ? eventData.text : previous.content + eventData.text } : previous);
              } else if (currentEvent === "done") {
                data = eventData;
              } else if (currentEvent === "error") {
                throw new Error(eventData.message ?? "Chat request failed.");
              }
            }
            currentEvent = "message";
            boundary = buffer.indexOf("\n\n");
          }
        }
      } else {
        data = await res.json();
      }
      if (!data) throw new Error("The chat stream ended before the reply was complete.");
      setSessionId(data.sessionId);
      setMessages((prev) => [...prev, data.message]);
      setStreamingMessage(null);
      setPendingConfirmation(data.pendingConfirmation ?? null);
      if (!data.pendingConfirmation) {
        setOrderPreview(null);
      }
      if (data.plannerMode) setPlannerMode(data.plannerMode);
      if (data.cart) setCart(data.cart);
      if (data.orders) setOrders(data.orders);
    } catch (err) {
      setStreamingMessage(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `⚠️ ${err instanceof Error ? err.message : "Something went wrong."}`,
          createdAt: new Date().toISOString()
        }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleSearchRestaurants = async (filters: {
    query: string;
    cuisine: string;
    veg: boolean;
    minRating: string;
    maxEtaMinutes: string;
    maxPriceForTwoRupees: string;
  }, scope: RestaurantScope) => {
    if (!profile) return;
    const requestId = ++browseRequest.current;
    setBrowseLoading(true);
    try {
      const params = new URLSearchParams();
      if (scope === "nearby") params.set("nearby", "true");
      if (filters.query.trim()) params.set("query", filters.query.trim());
      if (filters.cuisine) params.set("cuisine", filters.cuisine);
      if (filters.veg) params.set("veg", "true");
      if (filters.minRating) params.set("minRating", filters.minRating);
      if (filters.maxEtaMinutes) params.set("maxEtaMinutes", filters.maxEtaMinutes);
      if (filters.maxPriceForTwoRupees) {
        params.set("maxPriceForTwoRupees", filters.maxPriceForTwoRupees);
      }
      const res = await apiFetch(`/api/restaurants?${params.toString()}`);
      if (requestId !== browseRequest.current) return;
      if (res.status === 401) {
        setProfile(null);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (requestId === browseRequest.current) setRestaurants(data.restaurants ?? []);
      }
    } finally {
      if (requestId === browseRequest.current) setBrowseLoading(false);
    }
  };

  const handleLoadMenu = async (
    restaurantId: string
  ): Promise<{ restaurant: RestaurantItem; items: MenuItemDTO[] } | null> => {
    if (!profile) return null;
    const res = await apiFetch(`/api/restaurants/${encodeURIComponent(restaurantId)}/menu`);
    if (!res.ok) return null;
    return res.json();
  };

  const handleAddToCart = async (menuItemId: string, notes?: string) => {
    if (!profile) return;
    setCartBusy(true);
    try {
      const res = await apiFetch("/api/cart/items", {
        method: "POST",
        body: JSON.stringify({ menuItemId, quantity: 1, notes })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(`Blocked: ${data?.error?.message ?? "Could not add item"}`);
        return;
      }
      setCart(data);
      setPendingConfirmation(null);
      setOrderPreview(null);
      showToast("Added to cart", { actionLabel: "View Cart", actionTab: "cart" });
    } finally {
      setCartBusy(false);
    }
  };

  const handleUpdateCartQty = async (cartItemId: string, quantity: number) => {
    if (!profile) return;
    setCartBusy(true);
    try {
      const res = await apiFetch(`/api/cart/items/${encodeURIComponent(cartItemId)}`, {
        method: "PATCH",
        body: JSON.stringify({ quantity })
      });
      if (res.ok) {
        setCart(await res.json());
        setPendingConfirmation(null);
        setOrderPreview(null);
      }
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    if (!profile) return;
    setCartBusy(true);
    try {
      const res = await apiFetch("/api/cart", { method: "DELETE" });
      if (res.ok) {
        setCart(await res.json());
        setPendingConfirmation(null);
        setOrderPreview(null);
        showToast("Cart cleared");
      }
    } finally {
      setCartBusy(false);
    }
  };

  const handlePreviewOrderDirect = async (options: import("./ExperienceControls").CheckoutOptions = {}): Promise<OrderPreviewDTO | null> => {
    if (options.scheduledFor === "") { showToast("Choose a delivery time first."); return null; }
    if (!profile) return null;
    setCartBusy(true);
    try {
      const res = await apiFetch("/api/orders/preview", { method: "POST", body: JSON.stringify(options) });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not create order preview");
        return null;
      }
      setOrderPreview(data);
      setPendingConfirmation({
        confirmationId: data.confirmationId,
        totalPaise: data.totalPaise,
        totalFormatted: data.totalFormatted,
        restaurantName: data.restaurant.name,
        expiresAt: data.expiresAt,
        requiresHighValueReconfirm: data.requiresHighValueReconfirm,
        stage: data.requiresHighValueReconfirm
          ? "AWAITING_HIGH_VALUE_CONFIRM"
          : "AWAITING_FIRST_YES"
      });
      return data as OrderPreviewDTO;
    } finally {
      setCartBusy(false);
    }
  };

  const handleConfirmOrderDirect = async (
    confirmationId: string,
    highValueConfirmed: boolean
  ) => {
    if (!profile) return;
    setCartBusy(true);
    try {
      const res = await apiFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          confirmationId,
          highValueConfirmed,
          autoSimEnabled: true
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data?.error?.message ?? "Could not place order");
        return;
      }
      setPendingConfirmation(null);
      setOrderPreview(null);
      const [cartRes, ordersRes] = await Promise.all([
        apiFetch("/api/cart"),
        apiFetch("/api/orders")
      ]);
      if (cartRes.ok) setCart(await cartRes.json());
      if (ordersRes.ok) {
        const list = await ordersRes.json();
        setOrders(list.orders ?? []);
      }
      showToast(`Order ${data.orderNumber} placed!`, {
        actionLabel: "Track",
        actionTab: "orders"
      });
      setActiveTab("orders");
    } finally {
      setCartBusy(false);
    }
  };

  const handleCancelPreview = async () => {
    setOrderPreview(null);
    setPendingConfirmation(null);
    if (sessionId && profile) {
      await handleSendChat("no");
    }
  };

  const handleSaveProfile = async (patch: {
    name: string;
    dietaryPreference: DietaryPreference;
    allergens: string[];
    defaultAddress: string;
    defaultBudgetRupees: number;
  }) => {
    if (!profile) return;
    const res = await apiFetch("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(patch)
    });
    if (res.ok) {
      const data = await res.json();
      setProfile(data.user);
      setPendingConfirmation(null);
      setOrderPreview(null);
      await hydrateWorkspace();
      showToast("Safety profile updated");
    }
  };

  const handleOrderUpdated = useCallback((updated: OrderDTO) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }, []);

  const handleAdvanceOrder = async (orderId: string) => {
    if (!profile) return;
    const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/advance`, {
      method: "POST"
    });
    if (res.ok) {
      handleOrderUpdated(await res.json());
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!profile) return;
    const res = await apiFetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason: "Cancelled from Live Orders UI" })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data?.error?.message ?? "Unable to cancel order");
      return;
    }
    handleOrderUpdated(data);
    showToast(`Order ${data.orderNumber} cancelled`);
  };

  // Loading state while checking cookie session
  if (authChecking) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-tg-surface text-tg-on-surface-variant">
        <Loader2 className="h-6 w-6 animate-spin text-tg-primary" aria-hidden="true" />
        <span className="text-sm font-medium">Checking your session…</span>
      </div>
    );
  }

  // Signed-out landing flow — NO implicit demo-user auth
  if (!profile) {
    return (
      <div className="app-chat-canvas flex min-h-screen flex-col bg-tg-surface text-tg-on-surface">
        <header className="dining-header sticky top-0 z-30 backdrop-blur-md">
          <div className="dining-header-row mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            <Link href="/" className="flex items-center gap-3 rounded-xl">
              <span className="dining-brand-mark h-10 w-10 shrink-0">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="leading-none">
                <span className="block font-headline text-[20px] font-bold tracking-[-0.02em] text-tg-on-surface">
                  Twiggy Genie
                </span>
                <span className="hidden text-[11px] font-medium text-tg-on-surface-variant sm:block">
                  Safety-first food ordering
                </span>
              </div>
            </Link>
            <div className="flex items-center gap-2.5">
              <Link
                href="/login"
                className="rounded-full border border-tg-outline-variant bg-tg-surface-lowest px-4 py-2 text-[13px] font-semibold text-tg-on-surface transition-colors hover:border-tg-primary hover:text-tg-primary"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="rounded-full bg-tg-primary px-5 py-2 text-[13px] font-semibold text-tg-on-primary shadow-sm transition-colors hover:bg-tg-primary-container"
              >
                Create account
              </Link>
            </div>
          </div>
        </header>

        {bootError && (
          <div
            role="alert"
            className="border-b border-tg-error bg-tg-error-container px-4 py-2.5 text-center text-[12px] font-semibold text-tg-on-error-container"
          >
            {bootError}
          </div>
        )}

        <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-8 sm:px-6 md:py-12 lg:px-8">
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Left Editorial Hero & Features */}
            <section className="flex flex-col justify-between gap-8 rounded-[28px] border border-tg-outline-variant bg-tg-surface-lowest p-7 shadow-panel sm:p-10 lg:col-span-7 lg:p-12">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-tg-secondary-container px-3.5 py-1.5 text-[12px] font-semibold text-tg-on-secondary-container">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Account-isolated ordering · Curated demo catalog</span>
                </span>

                <h1 className="dining-title mt-6 text-[36px] font-extrabold leading-[1.06] tracking-[-0.03em] text-tg-on-surface sm:text-[48px] lg:text-[54px]">
                  Food ordering that{" "}
                  <span className="text-tg-primary">checks your safety</span>{" "}
                  before every bite.
                </h1>

                <p className="mt-4 max-w-2xl text-[15px] leading-[25px] text-tg-on-surface-variant sm:text-[16px]">
                  Create a customer account to save dietary preferences and blocked allergens, converse with Genie across curated menus, review itemized totals, and revisit your private order history anytime.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link
                    href="/signup"
                    className="rounded-full bg-tg-primary px-7 py-3.5 text-[14px] font-semibold text-tg-on-primary shadow-sm transition-colors hover:bg-tg-primary-container"
                  >
                    Create account
                  </Link>
                  <Link
                    href="/login"
                    className="rounded-full border border-tg-outline-variant bg-tg-surface-low px-7 py-3.5 text-[14px] font-semibold text-tg-on-surface transition-colors hover:border-tg-primary hover:bg-tg-surface-lowest"
                  >
                    Sign in
                  </Link>
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="rounded-2xl border border-tg-outline-variant bg-tg-surface p-4">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-tg-secondary-container font-mono text-[12px] font-bold text-tg-on-secondary-container">
                      01
                    </span>
                    <h2 className="mt-3 font-headline text-[16px] font-bold text-tg-on-surface">
                      Dietary &amp; allergen guard
                    </h2>
                    <p className="mt-1 text-[12px] leading-[18px] text-tg-on-surface-variant">
                      Server rules block conflicting dishes before they can enter your cart.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-tg-outline-variant bg-tg-surface p-4">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-citrus-100 font-mono text-[12px] font-bold text-citrus-800">
                      02
                    </span>
                    <h2 className="mt-3 font-headline text-[16px] font-bold text-tg-on-surface">
                      Explicit checkout gate
                    </h2>
                    <p className="mt-1 text-[12px] leading-[18px] text-tg-on-surface-variant">
                      Every order needs an expiring confirmation ID, plus re-confirmation above ₹2,000.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-tg-outline-variant bg-tg-surface p-4">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-tg-primary-soft font-mono text-[12px] font-bold text-tg-on-primary-soft">
                      03
                    </span>
                    <h2 className="mt-3 font-headline text-[16px] font-bold text-tg-on-surface">
                      Private order history
                    </h2>
                    <p className="mt-1 text-[12px] leading-[18px] text-tg-on-surface-variant">
                      HttpOnly sessions keep receipts, live SSE tracking, and cancellations strictly yours.
                    </p>
                  </div>
                </div>

                <div
                  role="note"
                  className="flex items-start gap-2.5 rounded-xl border border-tg-outline-variant bg-tg-surface-low p-3.5 text-[12px] leading-[18px] text-tg-on-surface-variant"
                >
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-tg-primary" aria-hidden="true" />
                  <span>
                    Restaurant menus use a curated demo catalog. Passwords are stored as salted scrypt hashes; password reset is not implemented.
                  </span>
                </div>
              </div>
            </section>

            {/* Right Deep-Forest Showcase Panel */}
            <aside className="auth-showcase relative isolate flex flex-col justify-between gap-8 overflow-hidden rounded-[28px] p-7 text-white shadow-elevated sm:p-10 lg:col-span-5">
              <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-35" />
              <span aria-hidden="true" className="genie-hero-orbit" />

              <div className="relative z-10 flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[11px] font-medium text-citrus-200">
                  MCP Commerce Workflow
                </span>
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-citrus-200 backdrop-blur-sm">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>

              <div className="landing-bowl relative z-10">
                <GenieBowl className="landing-bowl-art" />
                <span className="landing-bowl-caption">Your very own food genie</span>
              </div>

              <div className="relative z-10 space-y-5">
                <div>
                  <h2 className="font-headline text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-white sm:text-[30px]">
                    From craving to confirmed receipt in four clear checks.
                  </h2>
                  <p className="mt-2.5 text-[14px] leading-[22px] text-emerald-100/85">
                    Every Genie reply shows the live MCP tool trace so you can verify exactly what was searched, checked, and prepared.
                  </p>
                </div>

                <ol className="space-y-3">
                  {[
                    { step: "Search & Filter", detail: "Cuisine, veg, price, rating, and prep + travel ETA" },
                    { step: "Menu Verification", detail: "Structured allergen & diet checks in backend code" },
                    { step: "Itemized Preview", detail: "Expiring confirmation ID before any order is created" },
                    { step: "Live Tracking", detail: "Real-time SSE lifecycle updates & eligible cancellation" }
                  ].map((row, idx) => (
                    <li
                      key={row.step}
                      className="flex items-start gap-3.5 rounded-2xl border border-white/12 bg-white/10 p-3.5 backdrop-blur-sm"
                    >
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-citrus-500 font-mono text-[11px] font-bold text-[#112019]">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-[13px] font-semibold text-white">
                          {row.step}
                        </span>
                        <span className="block text-[12px] leading-[17px] text-emerald-100/80">
                          {row.detail}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-4 text-[12px] text-emerald-100/80">
                <span>PostgreSQL persisted accounts</span>
                <span className="font-mono text-[11px] text-citrus-200">HttpOnly · SameSite=Lax</span>
              </div>
            </aside>
          </div>
        </main>
      </div>
    );
  }

  const cartCount = cart?.itemCount ?? 0;
  const headerUserLabel = `${formatShortName(profile.name, profile.externalId)} • ${formatDietLabel(
    profile.dietaryPreference
  )}`;

  const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof Sparkles }> = [
    { key: "chat", label: "Genie", icon: Sparkles },
    { key: "browse", label: "Browse", icon: Store },
    { key: "orders", label: "Orders", icon: ReceiptText },
    { key: "cart", label: "Cart", icon: ShoppingBag }
  ];

  return (
    <div className="dining-app-shell flex min-h-screen flex-col bg-tg-surface text-tg-on-surface">
      {/* Shared Signed-In Header */}
      <header className="dining-header sticky top-0 z-30 backdrop-blur-md">
        <div className="dining-header-row mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className="flex items-center gap-3 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tg-primary"
          >
            <span className="dining-brand-mark h-10 w-10 shrink-0">
              <DiningMark />
            </span>
            <span className="text-left leading-none">
              <span className="block font-headline text-[20px] font-bold tracking-[-0.02em] text-tg-on-surface">
                Twiggy Genie
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.12em] text-tg-secondary sm:block">
                Safety-first dining
              </span>
            </span>
          </button>

          {/* Desktop Primary Nav */}
          <nav aria-label="Primary" className="hidden items-center gap-1 rounded-full border border-tg-outline-variant bg-tg-surface-low p-1 md:flex">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold transition-all duration-state-change ${
                    active
                      ? "dining-nav-active shadow-sm"
                      : "text-tg-on-surface-variant hover:bg-tg-surface-lowest hover:text-tg-on-surface"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                  {key === "cart" && cartCount > 0 && (
                    <span
                      role="status"
                      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-bold tabular-nums ${
                        active ? "bg-citrus-500 text-[#112019]" : "bg-tg-accent text-white"
                      }`}
                    >
                      {cartCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Signed-in Safety Profile Pill + Log out */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-tg-outline-variant bg-tg-surface-low py-1.5 pl-2 pr-3 transition-colors duration-state-change hover:border-tg-primary hover:bg-tg-surface-lowest focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tg-primary"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-tg-secondary-container text-tg-on-secondary-container">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="max-w-[145px] truncate text-[12px] font-semibold text-tg-on-surface">
                {headerUserLabel}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-tg-on-surface-variant" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              aria-label="Log out"
              className="inline-flex items-center gap-1.5 rounded-full border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-[12px] font-semibold text-tg-on-surface transition-colors hover:border-tg-error hover:bg-tg-error-container hover:text-tg-on-error-container"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden lg:inline">Log out</span>
            </button>
          </div>
        </div>
      </header>

      {bootError && (
        <div
          role="alert"
          className="border-b border-tg-error bg-tg-error-container px-4 py-2.5 text-center text-[12px] font-semibold text-tg-on-error-container"
        >
          {bootError}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === "chat" && (
          <ChatPanel
            messages={messages}
            streamingMessage={streamingMessage}
            loading={chatLoading}
            plannerMode={plannerMode}
            profile={profile}
            cart={cart}
            pendingConfirmation={pendingConfirmation}
            orderPreview={orderPreview}
            previewBusy={cartBusy}
            onSend={handleSendChat}
            onReset={() => {
              setSessionId(undefined);
              setMessages([]);
              setPendingConfirmation(null);
              setOrderPreview(null);
            }}
            onPreviewOrder={async () => {
              await handlePreviewOrderDirect();
            }}
            onConfirmOrder={handleConfirmOrderDirect}
            onCancelPreview={handleCancelPreview}
            onAddSuggestion={handleAddToCart}
            onOpenBrowse={() => setActiveTab("browse")}
            onOpenCart={() => setActiveTab("cart")}
            onOpenOrders={() => setActiveTab("orders")}
          />
        )}

        {activeTab === "browse" && (
          <RestaurantBrowser
            restaurants={restaurants}
            profile={profile}
            loading={browseLoading}
            cartBusy={cartBusy}
            scope={browseScope}
            favoriteIds={favorites.owner === profileId ? favorites.ids : []}
            onToggleFavorite={toggleFavorite}
            onScopeChange={setBrowseScope}
            onSearch={handleSearchRestaurants}
            onLoadMenu={handleLoadMenu}
            onAddToCart={handleAddToCart}
            onGoToCart={() => setActiveTab("cart")}
          />
        )}

        {activeTab === "orders" && (
          <OrderTracker
            orders={orders}
            onOrderUpdated={handleOrderUpdated}
            onAdvance={handleAdvanceOrder}
            onCancel={handleCancelOrder}
            onExplore={() => setActiveTab("browse")}
            showFullPageLink
            accountEmail={profile.email ?? undefined}
          />
        )}

        {activeTab === "cart" && (
          <CartPanel
            cart={cart}
            profile={profile}
            pendingConfirmation={pendingConfirmation}
            orderPreview={orderPreview}
            busy={cartBusy || chatLoading}
            onBrowse={() => setActiveTab("browse")}
            onAskGenie={() => setActiveTab("chat")}
            onUpdateQty={handleUpdateCartQty}
            onClearCart={handleClearCart}
            onPreviewOrder={handlePreviewOrderDirect}
            onOptionsChanged={() => { setPendingConfirmation(null); setOrderPreview(null); }}
            onCartUpdated={(updated) => { setCart(updated); setPendingConfirmation(null); setOrderPreview(null); }}
            onConfirmOrder={handleConfirmOrderDirect}
            onCancelPreview={handleCancelPreview}
          />
        )}
      </main>

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl bg-tg-secondary px-4 py-3 text-[12px] font-semibold text-tg-on-secondary shadow-elevated md:bottom-6 md:right-6"
        >
          <span>{toast.text}</span>
          {toast.actionLabel && toast.actionTab && (
            <button
              type="button"
              onClick={() => {
                setActiveTab(toast.actionTab!);
                setToast(null);
              }}
              className="underline"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-2.5 bottom-2.5 z-40 mx-auto grid max-w-xl grid-cols-4 gap-1 rounded-[22px] border border-tg-outline-variant bg-white/95 p-1.5 shadow-elevated backdrop-blur-md md:hidden"
      >
        {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              aria-current={active ? "page" : undefined}
              className={`group relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-[16px] px-1 py-1.5 transition-all duration-150 ${
                active
                  ? "dining-nav-active shadow-sm"
                  : "text-tg-on-surface-variant hover:bg-tg-surface-low hover:text-tg-primary"
              }`}
            >
              <span className={`relative inline-flex h-7 w-9 items-center justify-center rounded-full transition-colors ${active ? "bg-white/15" : "bg-transparent group-hover:bg-tg-surface-lowest"}`}>
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
                {key === "cart" && cartCount > 0 && (
                  <span className={`absolute -right-1 -top-1 inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 px-1 font-mono text-[9px] font-bold leading-none ${active ? "border-tg-primary bg-citrus-500 text-[#112019]" : "border-white bg-tg-accent text-white"}`}>
                    {cartCount}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-semibold leading-none tracking-[0.01em]">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={profile}
        onSave={handleSaveProfile}
        onLogout={handleLogout}
      />
    </div>
  );
}
