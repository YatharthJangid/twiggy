"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, Check, ChevronRight } from "lucide-react";
import {
  mintEvalToken,
  updateProfile,
  type AuthResponse,
  type DietType,
  type UserProfile,
} from "@/lib/api";
import {
  CANONICAL_ALLERGENS,
  DATASET_CITIES,
  DEMO_PROFILES,
  formatAllergenLabel,
  formatDietLabel,
  type DemoProfile,
} from "@/lib/constants";

const COMPACT_DIET_OPTIONS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Veg" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Egg" },
  { value: "nonveg", label: "Non-Veg" },
];

function demoDetailText(demo: DemoProfile): string {
  const parts: string[] = [];
  if (demo.allergens.length > 0) {
    parts.push(`No ${demo.allergens.map(formatAllergenLabel).join(", ").toLowerCase()}`);
  }
  if (demo.budget) parts.push(`₹${demo.budget} budget`);
  return parts.length > 0 ? parts.join(" · ") : "No dietary restrictions";
}

interface ProfileDrawerProps {
  open: boolean;
  token: string;
  profile: UserProfile;
  onClose: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onSwitchSession: (auth: AuthResponse) => void;
  onLogout: () => void;
}

export function ProfileDrawer(props: ProfileDrawerProps) {
  return (
    <AnimatePresence>
      {props.open && (
        <ProfileDrawerInner
          key={`${props.profile.user_id}-${props.profile.city}-${props.profile.diet}-${props.profile.allergens.join(",")}-${props.profile.default_budget}`}
          {...props}
        />
      )}
    </AnimatePresence>
  );
}

function ProfileDrawerInner({
  token,
  profile,
  onClose,
  onProfileUpdated,
  onSwitchSession,
  onLogout,
}: ProfileDrawerProps) {
  const [city, setCity] = useState(profile.city);
  const [address, setAddress] = useState(profile.address);
  const [diet, setDiet] = useState<DietType>(profile.diet);
  const [allergens, setAllergens] = useState<string[]>(profile.allergens);
  const [budget, setBudget] = useState(
    profile.default_budget > 0 ? String(profile.default_budget) : ""
  );
  const [saving, setSaving] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (key: string) => {
    setAllergens((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const updated = await updateProfile(token, {
        city,
        address: address.trim() || undefined,
        diet,
        allergens,
        default_budget: budget ? Math.max(0, Number(budget)) : 0,
      });
      onProfileUpdated(updated);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  const handleDemo = async (demo: DemoProfile) => {
    setDemoLoading(demo.label);
    setError(null);
    try {
      const auth = await mintEvalToken({
        city: demo.city,
        diet: demo.diet,
        allergens: demo.allergens,
        ...(demo.budget ? { budget: demo.budget } : {}),
      });
      onSwitchSession(auth);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo switch failed");
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#000000]/25 backdrop-blur-[2px]"
      />

      {/* Apple iOS/macOS inset grouped sheet */}
      <motion.div
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex h-full w-full max-w-[400px] flex-col bg-[#F5F5F7] shadow-[-12px_0_40px_rgba(0,0,0,0.08)]"
      >
        {/* Sticky header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-black/5 bg-[#F5F5F7]/90 px-5 backdrop-blur-md">
          <h2
            className="text-[17px] font-bold tracking-[-0.02em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E5E5E7] text-[#1D1D1F] transition-colors hover:bg-[#D8D8DC]"
            aria-label="Close preferences"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          id="preferences-form"
          onSubmit={handleSave}
          className="flex-1 space-y-5 overflow-y-auto px-4 py-5"
        >
          {error && (
            <div className="rounded-2xl bg-[#FEF3C7] px-4 py-2.5 text-[12.5px] font-medium text-[#B45309]">
              {error}
            </div>
          )}

          {/* Group 1 — Delivery */}
          <div>
            <div className="mb-1.5 px-2 text-[13px] font-medium text-[#545454]">
              Delivery
            </div>
            <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-[#FFFFFF]">
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <label
                  htmlFor="pref-city"
                  className="text-[14.5px] font-medium text-[#000000]"
                >
                  City
                </label>
                <select
                  id="pref-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="bg-transparent text-right text-[14.5px] font-medium text-[#545454] focus:text-[#000000] focus:outline-none"
                >
                  {DATASET_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="px-4 py-3">
                <label
                  htmlFor="pref-address"
                  className="mb-1 block text-[12.5px] font-medium text-[#545454]"
                >
                  Address
                </label>
                <input
                  id="pref-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-transparent text-[14.5px] text-[#000000] placeholder:text-[#86868B] focus:outline-none"
                  placeholder="Enter delivery address"
                />
              </div>
            </div>
          </div>

          {/* Group 2 — Diet sliding segmented control */}
          <div>
            <div className="mb-1.5 px-2 text-[13px] font-medium text-[#545454]">
              Diet
            </div>
            <div className="rounded-2xl bg-[#FFFFFF] p-2">
              <div className="grid grid-cols-4 rounded-full bg-[#F5F5F7] p-1">
                {COMPACT_DIET_OPTIONS.map((opt) => {
                  const active = diet === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDiet(opt.value)}
                      className={`relative rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${
                        active
                          ? "text-[#000000]"
                          : "text-[#545454] hover:text-[#000000]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="diet-segment"
                          transition={{
                            type: "spring",
                            stiffness: 520,
                            damping: 40,
                          }}
                          className="absolute inset-0 rounded-full bg-[#FFFFFF] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Group 3 — Allergies to avoid */}
          <div>
            <div className="mb-1.5 px-2 text-[13px] font-medium text-[#545454]">
              Allergies to avoid
            </div>
            <div className="flex flex-wrap gap-2 rounded-2xl bg-[#FFFFFF] p-4">
              {CANONICAL_ALLERGENS.map((a) => {
                const active = allergens.includes(a.key);
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => toggleAllergen(a.key)}
                    className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
                      active
                        ? "bg-[#000000] text-[#FFFFFF]"
                        : "bg-[#F5F5F7] text-[#545454] hover:bg-[#EBEBEF] hover:text-[#000000]"
                    }`}
                  >
                    {active && <Check className="h-3 w-3 stroke-[2.5]" />}
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 4 — Budget */}
          <div>
            <div className="mb-1.5 px-2 text-[13px] font-medium text-[#545454]">
              Order target
            </div>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFFFFF] px-4 py-3">
              <label
                htmlFor="pref-budget"
                className="text-[14.5px] font-medium text-[#000000]"
              >
                Budget per order
              </label>
              <div className="flex items-center gap-1">
                <span className="text-[14.5px] text-[#545454]">₹</span>
                <input
                  id="pref-budget"
                  type="number"
                  min={0}
                  placeholder="No limit"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="w-24 bg-transparent text-right text-[14.5px] font-medium text-[#000000] tabular-nums placeholder:text-[#86868B] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Group 5 — Switch Demo Profile */}
          <div>
            <div className="mb-1.5 px-2 text-[13px] font-medium text-[#545454]">
              Switch demo profile
            </div>
            <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-[#FFFFFF]">
              {DEMO_PROFILES.map((demo) => {
                const busy = demoLoading === demo.label;
                return (
                  <button
                    key={demo.label}
                    type="button"
                    disabled={demoLoading !== null}
                    onClick={() => void handleDemo(demo)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F5F5F7] disabled:opacity-50"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#000000] text-[10.5px] font-bold text-[#FFFFFF]">
                      {demo.city.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-[#000000]">
                        {demo.city} · {formatDietLabel(demo.diet)}
                      </div>
                      <div className="truncate text-[12px] text-[#545454] tabular-nums">
                        {demoDetailText(demo)}
                      </div>
                    </div>
                    {busy ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#545454]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[#86868B]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        {/* Sticky frosted footer */}
        <div className="shrink-0 border-t border-black/5 bg-[#F5F5F7]/90 px-4 pb-5 pt-3.5 backdrop-blur-md">
          <button
            type="submit"
            form="preferences-form"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#000000] py-3 text-[14.5px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="mt-2.5 w-full py-1 text-[13px] font-medium text-[#545454] transition-colors hover:text-[#E11900]"
          >
            Sign out
          </button>
        </div>
      </motion.div>
    </div>
  );
}
