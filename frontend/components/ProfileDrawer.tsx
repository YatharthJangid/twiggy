"use client";

import { useState } from "react";
import { X, Loader2, LogOut } from "lucide-react";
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
  DIET_OPTIONS,
  type DemoProfile,
} from "@/lib/constants";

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
  if (!props.open) return null;
  return (
    <ProfileDrawerInner
      key={`${props.profile.user_id}-${props.profile.city}-${props.profile.diet}-${props.profile.allergens.join(",")}-${props.profile.default_budget}`}
      {...props}
    />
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
      setError(err instanceof Error ? err.message : "Failed to save profile");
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
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1C1917]/25">
      <div className="flex h-full w-full max-w-[380px] flex-col border-l border-[#E7E5E4] bg-[#FFFFFF]">
        <div className="flex h-14 items-center justify-between border-b border-[#E7E5E4] px-5">
          <h2
            className="text-base font-bold text-[#1C1917]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Dietary Guardrails
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#57534E] hover:bg-[#F3F0EA] hover:text-[#1C1917]"
            aria-label="Close profile drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex-1 space-y-5 overflow-y-auto p-5">
          {error && (
            <div className="rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#B45309]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              City
            </label>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
            >
              {DATASET_CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Server-bound address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Diet
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DIET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setDiet(opt.value)}
                  className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                    diet === opt.value
                      ? "border-[#E85D04] bg-[#FFF7ED] text-[#E85D04]"
                      : "border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:text-[#1C1917]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Allergens (hard-blocked)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {CANONICAL_ALLERGENS.map((a) => {
                const active = allergens.includes(a.key);
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => toggleAllergen(a.key)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "border-[#B45309] bg-[#FFFBEB] text-[#B45309]"
                        : "border-[#E7E5E4] bg-[#FAF8F5] text-[#57534E] hover:text-[#1C1917]"
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Default budget (₹)
            </label>
            <input
              type="number"
              min={0}
              placeholder="0 (no cap)"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 font-mono text-sm text-[#1C1917] tabular-nums focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E85D04] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D04F00] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Guardrails
          </button>

          {/* Demo switcher */}
          <div className="border-t border-[#E7E5E4] pt-5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Switch demo user
            </div>
            <div className="flex flex-col gap-1.5">
              {DEMO_PROFILES.map((demo) => {
                const busy = demoLoading === demo.label;
                return (
                  <button
                    key={demo.label}
                    type="button"
                    disabled={demoLoading !== null}
                    onClick={() => void handleDemo(demo)}
                    className="flex items-center justify-between rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 font-mono text-xs text-[#1C1917] tabular-nums transition-colors hover:border-[#E85D04] hover:text-[#E85D04] disabled:opacity-50"
                  >
                    <span>{demo.label}</span>
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  </button>
                );
              })}
            </div>
          </div>
        </form>

        <div className="border-t border-[#E7E5E4] p-4">
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#E7E5E4] py-2 text-xs font-semibold text-[#57534E] transition-colors hover:bg-[#F3F0EA] hover:text-[#1C1917]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
