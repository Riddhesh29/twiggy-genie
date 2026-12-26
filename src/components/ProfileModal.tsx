"use client";

import { useEffect, useState } from "react";
import { Info, LogOut, Mail, X } from "lucide-react";
import {
  COMMON_ALLERGENS,
  type DietaryPreference,
  type UserProfile
} from "./ui-utils";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  onSave: (patch: {
    name: string;
    dietaryPreference: DietaryPreference;
    allergens: string[];
    defaultAddress: string;
    defaultBudgetRupees: number;
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

const DIET_OPTIONS: Array<{ value: DietaryPreference; label: string }> = [
  { value: "ANY", label: "Any" },
  { value: "NON_VEG", label: "Non-veg" },
  { value: "VEG", label: "Veg" },
  { value: "VEGAN", label: "Vegan" },
  { value: "JAIN", label: "Jain" },
  { value: "EGGETARIAN", label: "Eggetarian" }
];

export function ProfileModal({
  open,
  onClose,
  profile,
  onSave,
  onLogout
}: ProfileModalProps) {
  const [name, setName] = useState("");
  const [diet, setDiet] = useState<DietaryPreference>("ANY");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [address, setAddress] = useState("");
  const [budget, setBudget] = useState(500);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile && open) {
      setName(profile.name);
      setDiet(profile.dietaryPreference);
      setAllergens(profile.allergens);
      setAddress(profile.defaultAddress);
      setBudget(profile.defaultBudgetRupees);
    }
  }, [profile, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open || !profile) return null;

  const toggleAllergen = (a: string) => {
    setAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        name: name.trim() || profile.name,
        dietaryPreference: diet,
        allergens,
        defaultAddress: address.trim() || profile.defaultAddress,
        defaultBudgetRupees: budget
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-tg-inverse-surface/45 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="safety-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-[24px] border border-tg-outline-variant bg-tg-surface-lowest text-tg-on-surface shadow-elevated">
        <header className="editorial-banner flex items-start justify-between gap-4 px-6 py-5 text-white">
          <div>
            <h2
              id="safety-modal-title"
              className="font-headline text-[21px] font-bold leading-[26px] text-white"
            >
              Account &amp; Safety Profile
            </h2>
            <p className="mt-0.5 text-[12px] text-emerald-100/85">
              Dietary preferences and blocked allergens are enforced across Genie and Browse.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white transition-colors duration-state-change hover:bg-white/25"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSave} className="max-h-[75vh] space-y-4 overflow-y-auto px-6 py-5">
          {/* Signed-in account summary (no raw tokens/secrets exposed) */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-tg-outline-variant bg-tg-surface-low p-3">
            <div className="min-w-0">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-tg-on-surface-variant">
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                Signed in account
              </span>
              <span className="mt-0.5 block truncate font-mono text-[12px] font-medium text-tg-on-surface">
                {profile.email ?? profile.externalId}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                void onLogout();
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-tg-outline-variant bg-tg-surface-lowest px-3.5 py-1.5 text-[12px] font-semibold text-tg-error transition-colors hover:bg-tg-error-container"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sp-name" className="text-[12px] font-semibold text-tg-on-surface">
              Display name
            </label>
            <input
              id="sp-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-sm text-tg-on-surface focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sp-budget" className="text-[12px] font-semibold text-tg-on-surface">Default budget (₹)</label>
            <input id="sp-budget" type="number" min={100} max={100000} value={budget} onChange={(e) => setBudget(Number(e.target.value))} className="rounded-lg border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-sm text-tg-on-surface" />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sp-diet" className="text-[12px] font-semibold text-tg-on-surface">
              Dietary preference
            </label>
            <select
              id="sp-diet"
              value={diet}
              onChange={(e) => setDiet(e.target.value as DietaryPreference)}
              className="rounded-lg border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-sm text-tg-on-surface focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
            >
              {DIET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[12px] font-semibold text-tg-on-surface">
              Blocked allergens (enforced in code)
            </span>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((a) => {
                const active = allergens.includes(a);
                const label = a.replace("_", " ");
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(a)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold capitalize transition-colors duration-state-change ${
                      active
                        ? "bg-tg-error-container text-tg-on-error-container hover:bg-tg-error hover:text-white"
                        : "border border-tg-outline-variant bg-tg-surface-low text-tg-on-surface-variant hover:border-tg-primary hover:text-tg-on-surface"
                    }`}
                  >
                    <span>{label}</span>
                    {active && <X className="h-3 w-3" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="sp-address" className="text-[12px] font-semibold text-tg-on-surface">
              Delivery address
            </label>
            <textarea
              id="sp-address"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="rounded-lg border border-tg-outline-variant bg-tg-surface-lowest px-3 py-2 text-sm text-tg-on-surface focus:border-tg-primary focus:outline-none focus:ring-2 focus:ring-tg-primary/20"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-tg-outline-variant bg-tg-surface-low p-3 text-[11px] leading-[16px] text-tg-on-surface-variant">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Your session uses an HttpOnly, SameSite=Lax server-managed cookie (7-day expiry). Email verification is enforced for customer accounts; password reset is not implemented.
            </span>
          </div>

          <footer className="flex items-center justify-end gap-3 border-t border-tg-outline-variant pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-tg-surface-low px-4 py-2 text-[14px] font-semibold text-tg-on-surface transition-colors hover:bg-tg-surface-high"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-tg-primary px-5 py-2 text-[14px] font-semibold text-tg-on-primary transition-colors hover:bg-tg-primary-container disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save profile"}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}
