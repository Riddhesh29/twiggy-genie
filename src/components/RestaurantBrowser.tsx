"use client";

import { useEffect, useState } from "react";
import { DishAdd, RestaurantReviews } from "./ExperienceControls";
import { discoverRestaurants, type RestaurantSort } from "./restaurant-discovery";
import {
  Heart,
  Info,
  ChevronDown,
  Leaf,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
  Star,
  UtensilsCrossed,
  X
} from "lucide-react";
import { dishPhotoCredit, menuDishImage, restaurantCoverCredit, restaurantCoverDescription, restaurantCoverImage } from "./food-images";
import { NEARBY_RADIUS_KM, type RestaurantScope } from "@/lib/nearby";
import {
  formatDietLabel,
  type MenuItemDTO,
  type RestaurantItem,
  type UserProfile
} from "./ui-utils";

interface RestaurantBrowserProps {
  restaurants: RestaurantItem[];
  profile: UserProfile | null;
  loading: boolean;
  cartBusy: boolean;
  scope: RestaurantScope;
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
  onScopeChange: (scope: RestaurantScope) => void;
  onSearch: (filters: {
    query: string;
    cuisine: string;
    veg: boolean;
    minRating: string;
    maxEtaMinutes: string;
    maxPriceForTwoRupees: string;
  }, scope: RestaurantScope) => Promise<void>;
  onLoadMenu: (restaurantId: string) => Promise<{
    restaurant: RestaurantItem;
    items: MenuItemDTO[];
  } | null>;
  onAddToCart: (menuItemId: string, notes?: string) => Promise<void>;
  onGoToCart: () => void;
}

const CUISINES = [
  "",
  "Biryani",
  "South Indian",
  "North Indian",
  "Hyderabadi",
  "Asian",
  "Chinese",
  "Thai",
  "Italian",
  "Healthy",
  "Seafood",
  "Desserts",
  "Vegan",
  "Jain",
  "Street Food"
];

const CARD_GRADIENTS = [
  "from-[#0f5132] via-[#156942] to-[#0f766e]",
  "from-[#92400e] via-[#b45309] to-[#d97706]",
  "from-[#115e59] via-[#0f766e] to-[#0284c7]",
  "from-[#881337] via-[#9f1239] to-[#be123c]",
  "from-[#1e293b] via-[#334155] to-[#0f5132]",
  "from-[#365314] via-[#4d7c0f] to-[#0f766e]"
];

export function RestaurantBrowser({
  restaurants,
  profile,
  loading,
  cartBusy,
  scope,
  favoriteIds,
  onToggleFavorite,
  onScopeChange,
  onSearch,
  onLoadMenu,
  onAddToCart,
  onGoToCart
}: RestaurantBrowserProps) {
  const [sort, setSort] = useState<RestaurantSort>("recommended");
  const [sortOpen, setSortOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [veg, setVeg] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [minRating, setMinRating] = useState("");
  const [maxEtaMinutes, setMaxEtaMinutes] = useState("");
  const [maxPriceForTwoRupees, setMaxPriceForTwoRupees] = useState("");
  const [selected, setSelected] = useState<{
    restaurant: RestaurantItem;
    items: MenuItemDTO[];
  } | null>(null);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const runSearch = async (override?: Partial<{
    query: string;
    cuisine: string;
    veg: boolean;
    minRating: string;
    maxEtaMinutes: string;
    maxPriceForTwoRupees: string;
  }>) => {
    await onSearch({
      query: override?.query ?? query,
      cuisine: override?.cuisine ?? cuisine,
      veg: override?.veg ?? veg,
      minRating: override?.minRating ?? minRating,
      maxEtaMinutes: override?.maxEtaMinutes ?? maxEtaMinutes,
      maxPriceForTwoRupees: override?.maxPriceForTwoRupees ?? maxPriceForTwoRupees
    }, scope);
  };

  const changeScope = (next: RestaurantScope) => {
    if (next === scope) return;
    onScopeChange(next);
    void onSearch({ query, cuisine, veg, minRating, maxEtaMinutes, maxPriceForTwoRupees }, next);
  };

  const openMenu = async (r: RestaurantItem) => {
    setMenuLoading(true);
    setMenuError(null);
    try {
      const data = await onLoadMenu(r.id);
      if (!data) {
        setMenuError(`Could not load menu for ${r.name}.`);
        return;
      }
      setSelected(data);
    } finally {
      setMenuLoading(false);
    }
  };

  const clearFilters = () => {
    setQuery("");
    setCuisine("");
    setVeg(false);
    setOpenOnly(false);
    setMinRating("");
    setMaxEtaMinutes("");
    setMaxPriceForTwoRupees("");
    void onSearch({
      query: "",
      cuisine: "",
      veg: false,
      minRating: "",
      maxEtaMinutes: "",
      maxPriceForTwoRupees: ""
    }, scope);
  };

  const dietLabel = formatDietLabel(profile?.dietaryPreference);
  const allergenText =
    profile && profile.allergens.length > 0
      ? `${profile.allergens.map((a) => a.replace("_", " ")).join(", ")}-free`
      : "all allergens allowed";
  const visibleRestaurants = discoverRestaurants(restaurants, sort, scope === "saved" ? new Set(favoriteIds) : undefined)
    .filter((restaurant) => !openOnly || restaurant.isOpen);
  const openCount = visibleRestaurants.filter((r) => r.isOpen).length;
  const vegCount = visibleRestaurants.filter((r) => r.isVegOnly).length;
  const activeFilterCount = [query.trim(), cuisine, veg ? "veg" : "", openOnly ? "open" : "", minRating, maxEtaMinutes, maxPriceForTwoRupees].filter(Boolean).length;

  return (
    <div className="app-chat-canvas mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 pb-28 pt-5 sm:px-6 sm:pt-7 md:pb-12 lg:px-8">
      {/* Editorial Discovery Banner with Real Catalog Stats */}
      <section className="editorial-banner relative isolate overflow-hidden rounded-[28px] p-6 text-white shadow-elevated sm:p-8">
        <div className="soft-grid-light pointer-events-none absolute inset-0 opacity-25" />
        <span aria-hidden="true" className="genie-hero-orbit" />

        <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="flex max-w-2xl flex-col gap-2">
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold text-citrus-200 backdrop-blur-sm">
              <Info className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{scope === "nearby" ? `Local kitchens · Within ${NEARBY_RADIUS_KM} km` : scope === "saved" ? "Your saved kitchens" : "Complete restaurant catalog"}</span>
            </span>
            <h1 className="dining-title text-[32px] font-bold leading-[1.06] text-white md:text-[42px]">
              {scope === "nearby" ? "Explore kitchens nearby" : scope === "saved" ? "Your saved kitchens" : "Explore all kitchens"}
            </h1>
            <p className="text-[14px] leading-[21px] text-emerald-50/85">
              Delivering to{" "}
              <span className="font-semibold text-white">
                {profile?.defaultAddress ?? "your saved address"}
              </span>{" "}
              · Safety profile:{" "}
              <span className="font-semibold text-citrus-200">
                {dietLabel} &amp; {allergenText}
              </span>
            </p>
            <p className="text-[12px] leading-[18px] text-emerald-100/70">
              {scope === "nearby" ? `Kitchens within ${NEARBY_RADIUS_KM} km of your saved location.` : scope === "saved" ? "Your favorites saved on this device, across the full catalog." : "All catalog restaurants, including those outside the nearby radius."} ETA estimates include prep and travel time. Live traffic and courier GPS are not connected.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:min-w-[330px]">
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <span className="block font-headline text-[26px] font-bold leading-none tabular-nums text-white">
                {visibleRestaurants.length}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-emerald-100/80">
                Kitchens
              </span>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <span className="block font-headline text-[26px] font-bold leading-none tabular-nums text-citrus-200">
                {openCount}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-emerald-100/80">
                Open now
              </span>
            </div>
            <div className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-sm">
              <span className="block font-headline text-[26px] font-bold leading-none tabular-nums text-emerald-200">
                {vegCount}
              </span>
              <span className="mt-1 block text-[11px] font-medium text-emerald-100/80">
                Pure veg
              </span>
            </div>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Restaurant range" className="inline-flex gap-1 rounded-full border border-[#d8d1c0] bg-[#fffdf7] p-1">
          {(["nearby", "all", "saved"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={scope === option}
              onClick={() => changeScope(option)}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${scope === option ? "bg-[#254c3b] text-white" : "text-tg-on-surface-variant hover:bg-tg-surface-low"}`}
            >
              {option === "nearby" ? "Nearby" : option === "all" ? "All restaurants" : `Saved (${favoriteIds.length})`}
            </button>
          ))}
        </div>
        <p role="status" className="text-[13px] font-medium text-tg-on-surface-variant">
          {loading ? "Updating restaurants…" : `${visibleRestaurants.length} restaurant${visibleRestaurants.length === 1 ? "" : "s"} shown`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-[13px] font-semibold text-tg-on-surface-variant"><span>Sort by</span><div className="relative"><button type="button" aria-haspopup="listbox" aria-expanded={sortOpen} onClick={()=>setSortOpen(!sortOpen)} className="inline-flex min-w-48 items-center justify-between gap-4 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest px-4 py-2.5 text-[13px] font-semibold text-tg-on-surface shadow-sm transition hover:border-tg-primary hover:bg-tg-surface-low focus:outline-none focus:ring-2 focus:ring-tg-primary/20"><span>{{recommended:"Recommended",rating:"Highest rating",eta:"Fastest delivery",price:"Price for two"}[sort]}</span><ChevronDown size={16} className={`text-tg-primary transition-transform ${sortOpen?"rotate-180":""}`}/></button>{sortOpen&&<div role="listbox" aria-label="Sort restaurants" className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-1.5 shadow-xl ring-1 ring-black/5">{([ ["recommended","Recommended","Balanced nearby picks"],["rating","Highest rating","Top-rated kitchens first"],["eta","Fastest delivery","Shortest estimated wait"],["price","Price for two","Lower-cost kitchens first"] ] as const).map(([value,label,hint])=><button key={value} type="button" role="option" aria-selected={sort===value} onClick={()=>{setSort(value);setSortOpen(false);}} className={`flex w-full flex-col items-start rounded-xl px-3 py-2.5 text-left transition ${sort===value?"bg-tg-primary-soft text-tg-primary":"text-tg-on-surface hover:bg-tg-surface-low"}`}><span className="text-[13px] font-semibold">{label}</span><span className="text-[11px] font-normal opacity-70">{hint}</span></button>)}</div>}</div></div></div>

      {/* Search & Filter Bar */}
      <section
        aria-label="Search and filters"
        className="flex flex-col gap-3 rounded-2xl border border-tg-outline-variant bg-white/95 p-4 shadow-card backdrop-blur-sm lg:sticky lg:top-[72px] lg:z-20"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch();
          }}
          className="browse-filter-form grid grid-cols-1 items-center gap-3 lg:grid-cols-12"
        >
          <div className="relative flex items-center lg:col-span-4">
            <Search
              className="pointer-events-none absolute left-3.5 h-4 w-4 text-tg-outline"
              aria-hidden="true"
            />
            <label htmlFor="browse-search-input" className="sr-only">
              Search restaurants or cuisines
            </label>
            <input
              id="browse-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search South Indian, biryani, bowls…"
              className="w-full rounded-full border border-tg-outline-variant bg-tg-surface-low py-2.5 pl-10 pr-20 text-[14px] text-tg-on-surface placeholder:text-tg-outline focus:border-tg-primary focus:bg-tg-surface-lowest focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
            />
            <button type="submit" className="absolute right-2 rounded-full bg-tg-primary px-3 py-1 text-xs font-semibold text-white">
              Search
            </button>
          </div>

          <div className="browse-filter-options flex flex-wrap items-center gap-2 lg:col-span-8 lg:justify-end">
            <select
              aria-label="Cuisine filter"
              value={cuisine}
              onChange={(e) => {
                setCuisine(e.target.value);
                void runSearch({ cuisine: e.target.value });
              }}
              className="w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-tg-outline-variant bg-tg-surface-lowest px-3.5 py-2.5 pr-9 text-[12px] font-semibold text-tg-on-surface shadow-sm transition hover:border-tg-primary hover:bg-tg-surface-low focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20 sm:flex-1 lg:w-auto lg:min-w-[132px] lg:flex-none"
            >
              {CUISINES.map((c) => (
                <option key={c} value={c}>
                  {c || "All cuisines"}
                </option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={veg}
              onClick={() => {
                const next = !veg;
                setVeg(next);
                void runSearch({ veg: next });
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12px] font-semibold transition-colors duration-state-change ${
                veg
                  ? "border-tg-secondary bg-tg-secondary text-white shadow-sm"
                  : "border-tg-outline-variant bg-tg-surface-low text-tg-on-surface hover:border-tg-secondary hover:bg-tg-surface-lowest"
              }`}
            >
              <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Veg only</span>
            </button>

            <button
              type="button"
              aria-pressed={openOnly}
              onClick={() => setOpenOnly((value) => !value)}
              className={`rounded-full border px-3.5 py-2 text-[12px] font-semibold transition-colors ${openOnly ? "border-tg-secondary bg-tg-secondary text-white" : "border-tg-outline-variant bg-tg-surface-low text-tg-on-surface hover:border-tg-secondary"}`}
            >
              Open now
            </button>

            <select
              aria-label="Minimum rating"
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value);
                void runSearch({ minRating: e.target.value });
              }}
              className="w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-tg-outline-variant bg-tg-surface-lowest px-3.5 py-2.5 pr-9 text-[12px] font-semibold text-tg-on-surface shadow-sm transition hover:border-tg-primary hover:bg-tg-surface-low focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20 sm:flex-1 lg:w-auto lg:min-w-[132px] lg:flex-none"
            >
              <option value="">Any rating</option>
              <option value="4.0">Rated 4.0+</option>
              <option value="4.3">Rated 4.3+</option>
              <option value="4.5">Rated 4.5+</option>
              <option value="4.7">Rated 4.7+</option>
            </select>

            <select
              aria-label="Delivery ETA"
              value={maxEtaMinutes}
              onChange={(e) => {
                setMaxEtaMinutes(e.target.value);
                void runSearch({ maxEtaMinutes: e.target.value });
              }}
              className="w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-tg-outline-variant bg-tg-surface-lowest px-3.5 py-2.5 pr-9 text-[12px] font-semibold text-tg-on-surface shadow-sm transition hover:border-tg-primary hover:bg-tg-surface-low focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20 sm:flex-1 lg:w-auto lg:min-w-[132px] lg:flex-none"
            >
              <option value="">Any ETA</option>
              <option value="25">Under 25 mins</option>
              <option value="30">Under 30 mins</option>
              <option value="35">Under 35 mins</option>
              <option value="45">Under 45 mins</option>
            </select>

            <select
              aria-label="Price for two"
              value={maxPriceForTwoRupees}
              onChange={(e) => {
                setMaxPriceForTwoRupees(e.target.value);
                void runSearch({ maxPriceForTwoRupees: e.target.value });
              }}
              className="w-full min-w-0 cursor-pointer appearance-none rounded-xl border border-tg-outline-variant bg-tg-surface-lowest px-3.5 py-2.5 pr-9 text-[12px] font-semibold text-tg-on-surface shadow-sm transition hover:border-tg-primary hover:bg-tg-surface-low focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20 sm:flex-1 lg:w-auto lg:min-w-[132px] lg:flex-none"
            >
              <option value="">Any price</option>
              <option value="500">Under ₹500 for two</option>
              <option value="800">Under ₹800 for two</option>
              <option value="1200">Under ₹1,200 for two</option>
            </select>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-full bg-tg-error-container px-3 py-2 text-[12px] font-semibold text-tg-on-error-container transition-colors hover:bg-tg-error hover:text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Reset ({activeFilterCount})</span>
              </button>
            )}
          </div>
        </form>
      </section>

      {menuError && (
        <div
          role="alert"
          className="rounded-xl border border-tg-error bg-tg-error-container px-4 py-3 text-[13px] font-medium text-tg-on-error-container"
        >
          {menuError}
        </div>
      )}

      {/* Restaurant Grid */}
      {loading ? (
        <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest py-16 text-sm text-tg-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin text-tg-primary" aria-hidden="true" />
          <span>Loading restaurants…</span>
        </div>
      ) : visibleRestaurants.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest px-6 py-14 text-center shadow-card">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-tg-primary-soft text-tg-primary">
            <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 className="font-headline text-[20px] font-semibold text-tg-on-surface">
            {scope === "saved" && favoriteIds.length === 0 ? "No saved kitchens yet" : "No matching restaurants"}
          </h2>
          <p className="max-w-sm text-[14px] text-tg-on-surface-variant">
            {scope === "saved" && favoriteIds.length === 0 ? "Tap the heart on a restaurant to save it here." : "No kitchens match those exact filters. Try relaxing your ETA, rating, or price range."}
          </p>
          <button
            type="button"
            onClick={scope === "saved" && favoriteIds.length === 0 ? () => changeScope("all") : clearFilters}
            className="mt-1 rounded-full bg-tg-primary px-5 py-2 text-[13px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container"
          >
            {scope === "saved" && favoriteIds.length === 0 ? "Browse restaurants" : "Clear all filters"}
          </button>
        </div>
      ) : (
        <section aria-label="Restaurant listings" className="space-y-4">
          <div className="dining-section-heading">
            <div>
              <span className="section-kicker">THE KITCHEN LIST</span>
              <h2 className="dining-title mt-1 text-[28px] font-bold text-tg-on-surface">Discover your next bite</h2>
            </div>
          </div>
          <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {visibleRestaurants.map((r, idx) => (
            <article
              key={r.id}
              className={`restaurant-card relative group flex h-full cursor-pointer flex-col overflow-hidden rounded-[22px] border border-tg-outline-variant bg-tg-surface-lowest shadow-card transition duration-150 hover:-translate-y-0.5 hover:border-tg-primary hover:shadow-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tg-primary ${
                r.isOpen ? "" : "opacity-85"
              }`}
            >
              <button type="button" className="restaurant-open-button" aria-label={`View menu for ${r.name}`} onClick={() => void openMenu(r)} />
              {/* Offline-safe culinary banner header */}
              <div
                className={`relative flex h-40 flex-col justify-between overflow-hidden bg-gradient-to-br p-4 text-white ${
                  r.isOpen
                    ? CARD_GRADIENTS[idx % CARD_GRADIENTS.length]
                    : "from-[#334155] via-[#475569] to-[#64748b]"
                }`}
              >
                <img
                  src={restaurantCoverImage(r)}
                  alt={restaurantCoverDescription(r)}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/25" />
                
                

                <div className="relative flex items-start justify-between gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.06em] ${
                      r.isOpen
                        ? "bg-white/20 text-white backdrop-blur-sm"
                        : "bg-black/45 text-white/95 backdrop-blur-sm"
                    }`}
                  >
                    {r.isOpen
                      ? r.isVegOnly
                        ? "Pure Veg · Open"
                        : "Open Now"
                      : `Closed · ${r.opensAt}`}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="restaurant-save-button"
                      aria-label={`${favoriteIds.includes(r.id) ? "Remove saved" : "Save"} ${r.name}`}
                      aria-pressed={favoriteIds.includes(r.id)}
                      onClick={() => onToggleFavorite(r.id)}
                    >
                      <Heart className={`h-4 w-4 ${favoriteIds.includes(r.id) ? "fill-current" : ""}`} aria-hidden="true" />
                    </button>
                  <span className="inline-flex items-center gap-1 rounded-full bg-tg-surface-lowest px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-tg-on-surface shadow-sm">
                    {r.rating.toFixed(1)}
                    <Star className="h-3 w-3 fill-amber-500 text-amber-500" aria-hidden="true" />
                  </span>
                  </div>
                </div>

                <div className="relative flex items-end justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block truncate font-headline text-[18px] font-bold leading-tight text-white drop-shadow-sm">
                      {r.cuisines[0] ?? "Kitchen"}
                    </span>
                    <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-white/85">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{r.neighborhood || r.city}</span>
                    </span>
                  </div>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/18 text-white backdrop-blur-sm transition-transform group-hover:scale-105">
                    <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[19px] font-bold leading-[24px] tracking-[-0.015em] text-tg-on-surface">
                    {r.name}
                  </h2>
                  <p className="line-clamp-1 text-[12px] text-tg-on-surface-variant">
                    {r.cuisines.join(" • ")}
                  </p>
                  {r.descriptionFlaggedInjection && (
                    <span className="mt-1 inline-flex w-fit items-center gap-1 rounded-full bg-tg-warning-container px-2.5 py-0.5 text-[10px] font-semibold text-tg-on-warning-container">
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Untrusted description flagged
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-tg-outline-variant pt-3 text-tg-on-surface-variant">
                  <div className="flex flex-col">
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-tg-on-surface">
                      ~{r.etaMinutes}m
                    </span>
                    <span className="truncate text-[10px]">
                      {r.prepTimeMinutes}+{r.travelTimeMinutes}m est.
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-tg-on-surface">
                      {r.distanceKm} km
                    </span>
                    <span className="truncate text-[10px]">distance</span>
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="font-mono text-[12px] font-semibold tabular-nums text-tg-on-surface">
                      {r.avgPriceForTwoFormatted}
                    </span>
                    <span className="text-[10px]">for two</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
          </div>
        </section>
      )}

      {/* Restaurant Menu Loading Overlay */}
      {menuLoading && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-tg-inverse-surface/30 backdrop-blur-sm"
          aria-live="polite"
        >
          <div className="flex items-center gap-2.5 rounded-full border border-tg-outline-variant bg-tg-surface-lowest px-5 py-3 text-sm font-semibold text-tg-on-surface shadow-elevated">
            <Loader2 className="h-4 w-4 animate-spin text-tg-primary" aria-hidden="true" />
            <span>Loading safety-checked menu…</span>
          </div>
        </div>
      )}

      {/* Restaurant Menu Modal Dialog (matching Stitch browse_restaurants.html) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-tg-inverse-surface/45 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="menu-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelected(null);
          }}
        >
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-tg-outline-variant bg-tg-surface-lowest p-6 text-tg-on-surface shadow-elevated">
            <header className="flex items-start justify-between gap-4 border-b border-tg-outline-variant pb-4">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-tg-secondary">
                  Menu • Safety Checked
                </span>
                <h2
                  id="menu-modal-title"
                  className="mt-0.5 font-headline text-[24px] font-semibold leading-[30px] text-tg-on-surface"
                >
                  {selected.restaurant.name}
                </h2>
                <p className="mt-0.5 text-[12px] text-tg-on-surface-variant">
                  {selected.restaurant.cuisines.join(" • ")} •{" "}
                  {selected.restaurant.rating.toFixed(1)} ★ •{" "}
                  Estimated ETA ~{selected.restaurant.etaMinutes} min •{" "}
                  {selected.restaurant.isOpen ? "Open" : "Closed"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="Close menu"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tg-surface-low text-tg-on-surface transition-colors hover:bg-tg-surface-high"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </header>

            <div className="relative mt-4 h-36 overflow-hidden rounded-xl bg-tg-surface-high sm:h-44">
              <img
                src={restaurantCoverImage(selected.restaurant)}
                alt={restaurantCoverDescription(selected.restaurant)}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
              <span className="absolute bottom-3 left-3 rounded-full bg-black/45 px-3 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                {selected.restaurant.cuisines.slice(0, 2).join(" · ") || "Freshly made"}
              </span>
            </div>

              {restaurantCoverCredit(selected.restaurant) && (
                <p className="mt-2 text-xs text-tg-on-surface-variant">
                  Photo by <a className="underline" href={restaurantCoverCredit(selected.restaurant)?.source} target="_blank" rel="noreferrer">{restaurantCoverCredit(selected.restaurant)?.author}</a>
                  {" · "}<a className="underline" href={restaurantCoverCredit(selected.restaurant)?.licenseUrl} target="_blank" rel="noreferrer">{restaurantCoverCredit(selected.restaurant)?.license}</a>
                  {" · Resized"}
                </p>
              )}

            {selected.restaurant.descriptionFlaggedInjection && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-tg-warning bg-tg-warning-container px-3.5 py-2.5 text-[12px] text-tg-on-warning-container">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  <strong>Untrusted data warning:</strong> This description contains instruction-like text and is displayed strictly as plain data. Safety checks use structured catalog metadata only.
                </span>
              </div>
            )}

            <p className="mt-3 rounded-lg bg-tg-surface-low px-3.5 py-2 text-[12px] text-tg-on-surface-variant">
              {selected.restaurant.description}
            </p>

            <RestaurantReviews key={selected.restaurant.id} id={selected.restaurant.id} />
            <div className="scrollbar-thin my-4 flex flex-1 flex-col gap-3 overflow-y-auto pr-1">
              {selected.items.length === 0 ? (
                <p className="py-8 text-center text-sm text-tg-on-surface-variant">
                  No menu items available for this restaurant.
                </p>
              ) : (
                selected.items.map((item) => {
                  const blocked = !item.constraintCheck.allowed;
                  const closed = !selected.restaurant.isOpen;
                  const disabled = blocked || closed || !item.isAvailable || cartBusy;
                  const dietBadges: string[] = [];
                  if (item.isVegan) dietBadges.push("Vegan");
                  else if (item.isVeg) dietBadges.push("Veg");
                  else if (item.isEggetarian) dietBadges.push("Egg");
                  else dietBadges.push("Non-Veg");
                  if (item.isJainFriendly) dietBadges.push("Jain");

                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col justify-between gap-4 rounded-xl border p-4 sm:flex-row sm:items-center ${
                        blocked
                          ? "border-tg-error bg-tg-error-container opacity-95"
                          : "border-tg-outline-variant bg-tg-surface-lowest"
                      }`}
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <img
                          src={menuDishImage(item)}
                          alt={item.name}
                          loading="lazy"
                          className="h-16 w-16 shrink-0 rounded-xl object-cover sm:h-[72px] sm:w-[72px]"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              blocked
                                ? "bg-tg-error text-tg-on-error"
                                : "bg-tg-secondary-container text-tg-on-secondary-container"
                            }`}
                          >
                            {blocked
                              ? `Blocked • ${item.constraintCheck.violations[0]?.code ?? "Constraint"}`
                              : dietBadges.join(" • ")}
                          </span>
                          <h3
                            className={`text-[16px] font-semibold ${
                              blocked ? "text-tg-on-error-container" : "text-tg-on-surface"
                            }`}
                          >
                            {item.name}
                          </h3>
                        </div>
                        {dishPhotoCredit(item.name) && (
                          <a href={dishPhotoCredit(item.name)} target="_blank" rel="noreferrer" className="text-xs underline text-tg-on-surface-variant">
                            Photo credit
                          </a>
                        )}
                        <p
                          className={`text-[12px] leading-[18px] ${
                            blocked
                              ? "text-tg-on-error-container"
                              : "text-tg-on-surface-variant"
                          }`}
                        >
                          {item.description} • {item.prepTimeMinutes} mins prep.
                        </p>
                        <span
                          className={`font-mono text-[12px] ${
                            blocked
                              ? "text-tg-on-error-container"
                              : "text-tg-on-surface-variant"
                          }`}
                        >
                          {blocked
                            ? item.constraintCheck.violations[0]?.message
                            : `Allergens: ${
                                item.allergens.length > 0
                                  ? item.allergens.join(", ")
                                  : "None listed"
                              }`}
                        </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end">
                        <span
                          className={`font-mono text-[13px] font-medium tabular-nums ${
                            blocked ? "text-tg-on-error-container" : "text-tg-on-surface"
                          }`}
                        >
                          {item.priceFormatted}
                        </span>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => void onAddToCart(item.id)}
                          className={`rounded-full px-4 py-1.5 text-[12px] font-semibold transition-colors duration-state-change ${
                            disabled
                              ? "cursor-not-allowed bg-tg-surface-highest text-tg-outline"
                              : "bg-tg-primary text-tg-on-primary hover:bg-tg-primary-container"
                          }`}
                        >
                          {closed
                            ? "Closed"
                            : blocked
                              ? "Blocked"
                              : !item.isAvailable
                                ? "Unavailable"
                                : "Add"}
                        </button>
                        <DishAdd id={item.id} name={item.name} category={item.category} disabled={disabled} onAdd={onAddToCart} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-tg-outline-variant pt-4">
              <span className="text-[12px] text-tg-on-surface-variant">
                Items added go to your Cart for preview.
              </span>
              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  onGoToCart();
                }}
                className="rounded-full bg-tg-primary px-5 py-2 text-[14px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container"
              >
                Go to Cart
              </button>
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}
