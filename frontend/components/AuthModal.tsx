"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronRight, Loader2 } from "lucide-react";
import {
  login,
  mintEvalToken,
  signup,
  type AuthResponse,
  type DietType,
} from "@/lib/api";
import {
  CANONICAL_ALLERGENS,
  DATASET_CITIES,
  DEMO_PROFILES,
  DIET_OPTIONS,
  formatAllergenLabel,
  formatDietLabel,
  type DemoProfile,
} from "@/lib/constants";

interface AuthModalProps {
  onAuthenticated: (auth: AuthResponse) => void;
}

function demoDetailText(demo: DemoProfile): string {
  const parts: string[] = [];
  if (demo.allergens.length > 0) {
    parts.push(`No ${demo.allergens.map(formatAllergenLabel).join(", ").toLowerCase()}`);
  }
  if (demo.budget) {
    parts.push(`₹${demo.budget} budget`);
  }
  return parts.length > 0 ? parts.join(" · ") : "No dietary restrictions";
}

function demoMonogram(city: string): string {
  return city.slice(0, 2).toUpperCase();
}

export function AuthModal({ onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [city, setCity] = useState<string>("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budget, setBudget] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (key: string) => {
    setAllergens((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const auth =
        tab === "login"
          ? await login({ email, password })
          : await signup({
              email,
              password,
              name: name || undefined,
              city,
              address: address || undefined,
              diet,
              allergens,
              default_budget: budget ? Number(budget) : 0,
            });
      onAuthenticated(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (demo: DemoProfile) => {
    setError(null);
    setDemoLoading(demo.label);
    try {
      const auth = await mintEvalToken({
        city: demo.city,
        diet: demo.diet,
        allergens: demo.allergens,
        ...(demo.budget ? { budget: demo.budget } : {}),
      });
      onAuthenticated(auth);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start demo session"
      );
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-[#FFFFFF] px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[430px] rounded-3xl border border-[#EEEEEE] bg-[#FFFFFF] p-8 shadow-[0_12px_48px_rgba(0,0,0,0.06)]"
      >
        <div className="text-center">
          <h1
            className="text-[26px] font-bold tracking-[-0.03em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {tab === "login" ? "Sign in to Twiggy" : "Create your Twiggy account"}
          </h1>
          <p className="mt-1.5 text-[14px] text-[#545454]">
            {tab === "login"
              ? "Personalized ordering with your preferences saved."
              : "Set your city and dietary preferences once."}
          </p>
        </div>

        {/* Apple-style sliding segmented control */}
        <div className="mt-6 flex rounded-full bg-[#F5F5F7] p-1">
          {(
            [
              { id: "login", label: "Sign in" },
              { id: "signup", label: "Create account" },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`relative flex-1 rounded-full py-2 text-[13px] font-semibold transition-colors ${
                  active ? "text-[#000000]" : "text-[#545454] hover:text-[#000000]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="auth-mode"
                    transition={{ type: "spring", stiffness: 520, damping: 40 }}
                    className="absolute inset-0 rounded-full bg-[#FFFFFF] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-4 rounded-2xl bg-[#FEF3C7] px-4 py-2.5 text-[12.5px] font-medium text-[#B45309]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-3">
          {tab === "signup" && (
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
                Name
              </span>
              <input
                type="text"
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-transparent bg-[#F5F5F7] px-3.5 py-2.5 text-[14.5px] text-[#000000] placeholder:text-[#86868B] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
              />
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
              Email
            </span>
            <input
              type="email"
              required
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F5F5F7] px-3.5 py-2.5 text-[14.5px] text-[#000000] placeholder:text-[#86868B] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
              Password
            </span>
            <input
              type="password"
              required
              minLength={tab === "signup" ? 6 : 1}
              placeholder={tab === "signup" ? "At least 6 characters" : "Password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-[#F5F5F7] px-3.5 py-2.5 text-[14.5px] text-[#000000] placeholder:text-[#86868B] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
            />
          </label>

          {tab === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
                    City
                  </span>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl border border-transparent bg-[#F5F5F7] px-3 py-2.5 text-[14px] text-[#000000] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    {DATASET_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
                    Budget
                  </span>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-[#86868B]">
                      ₹
                    </span>
                    <input
                      type="number"
                      min={0}
                      placeholder="No limit"
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="w-full rounded-xl border border-transparent bg-[#F5F5F7] py-2.5 pl-7 pr-3 text-[14px] text-[#000000] tabular-nums placeholder:text-[#86868B] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-medium text-[#545454]">
                  Delivery address
                </span>
                <input
                  type="text"
                  placeholder="Optional"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full rounded-xl border border-transparent bg-[#F5F5F7] px-3.5 py-2.5 text-[14px] text-[#000000] placeholder:text-[#86868B] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </label>

              <div>
                <span className="mb-1.5 block text-[12.5px] font-medium text-[#545454]">
                  Diet
                </span>
                <div className="grid grid-cols-4 gap-1 rounded-full bg-[#F5F5F7] p-1">
                  {DIET_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDiet(opt.value)}
                      className={`rounded-full py-1.5 text-[12.5px] font-semibold transition-colors ${
                        diet === opt.value
                          ? "bg-[#FFFFFF] text-[#000000] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                          : "text-[#545454] hover:text-[#000000]"
                      }`}
                    >
                      {opt.label === "Eggetarian" ? "Egg" : opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[12.5px] font-medium text-[#545454]">
                  Allergies to avoid
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CANONICAL_ALLERGENS.map((a) => {
                    const active = allergens.includes(a.key);
                    return (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => toggleAllergen(a.key)}
                        className={`rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                          active
                            ? "bg-[#000000] text-[#FFFFFF]"
                            : "bg-[#F5F5F7] text-[#545454] hover:bg-[#EBEBEF] hover:text-[#000000]"
                        }`}
                      >
                        {a.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#000000] py-3 text-[14.5px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === "login" ? "Continue" : "Create account"}
          </button>
        </form>

        {/* Apple inset-grouped demo profile list */}
        <div className="mt-7">
          <div className="mb-3 flex items-center gap-3">
            <span className="h-px flex-1 bg-[#EEEEEE]" />
            <span className="text-[12.5px] font-medium text-[#86868B]">
              Or try a demo profile
            </span>
            <span className="h-px flex-1 bg-[#EEEEEE]" />
          </div>

          <div className="divide-y divide-black/5 overflow-hidden rounded-2xl bg-[#F5F5F7]">
            {DEMO_PROFILES.map((demo) => {
              const busy = demoLoading === demo.label;
              return (
                <button
                  key={demo.label}
                  type="button"
                  disabled={demoLoading !== null}
                  onClick={() => void handleDemo(demo)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#EBEBEF] disabled:opacity-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#000000] text-[11.5px] font-bold tracking-tight text-[#FFFFFF]">
                    {demoMonogram(demo.city)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px] font-semibold text-[#000000]">
                      {demo.city} · {formatDietLabel(demo.diet)}
                    </div>
                    <div className="truncate text-[12.5px] text-[#545454] tabular-nums">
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
      </motion.div>
    </div>
  );
}
