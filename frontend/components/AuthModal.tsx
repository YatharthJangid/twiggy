"use client";

import { useState } from "react";
import { ShieldCheck, Loader2 } from "lucide-react";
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
  type DemoProfile,
} from "@/lib/constants";

interface AuthModalProps {
  onAuthenticated: (auth: AuthResponse) => void;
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
      setError(err instanceof Error ? err.message : "Failed to start demo session");
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-[#FAF8F5] px-4 py-8">
      <div className="w-full max-w-[460px] rounded-2xl border border-[#E7E5E4] bg-[#FFFFFF] p-6">
        <div className="mb-5 flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[#15803D]" />
          <h1
            className="text-xl font-bold tracking-[-0.02em] text-[#1C1917]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Sign in to Twiggy Genie
          </h1>
        </div>

        {/* 1-Click Quick Demo Profiles */}
        <div className="mb-5 border-b border-[#E7E5E4] pb-5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Quick demo profiles
          </div>
          <div className="flex flex-wrap gap-2">
            {DEMO_PROFILES.map((demo) => {
              const busy = demoLoading === demo.label;
              return (
                <button
                  key={demo.label}
                  type="button"
                  disabled={demoLoading !== null}
                  onClick={() => void handleDemo(demo)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-1.5 font-mono text-[11px] font-medium text-[#1C1917] tabular-nums transition-colors hover:border-[#E85D04] hover:text-[#E85D04] disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                  {demo.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Auth tabs */}
        <div className="mb-4 flex rounded-lg bg-[#F3F0EA] p-1">
          <button
            type="button"
            onClick={() => {
              setTab("login");
              setError(null);
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
              tab === "login"
                ? "bg-[#FFFFFF] text-[#1C1917]"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            Log in
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("signup");
              setError(null);
            }}
            className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
              tab === "signup"
                ? "bg-[#FFFFFF] text-[#1C1917]"
                : "text-[#57534E] hover:text-[#1C1917]"
            }`}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#B45309]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          {tab === "signup" && (
            <input
              type="text"
              placeholder="Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/70 focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
            />
          )}

          <input
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/70 focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
          />

          <input
            type="password"
            required
            minLength={tab === "signup" ? 6 : 1}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/70 focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
          />

          {tab === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
                >
                  {DATASET_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  placeholder="Budget ₹ (optional)"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 font-mono text-sm text-[#1C1917] tabular-nums placeholder:font-sans placeholder:text-[#57534E]/70 focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
                />
              </div>

              <input
                type="text"
                placeholder="Delivery address (optional)"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-lg border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]/70 focus:border-[#E85D04] focus:bg-[#FFFFFF] focus:outline-none"
              />

              <div>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Diet
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIET_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDiet(opt.value)}
                      className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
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
                  Allergens
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CANONICAL_ALLERGENS.map((a) => {
                    const active = allergens.includes(a.key);
                    return (
                      <button
                        key={a.key}
                        type="button"
                        onClick={() => toggleAllergen(a.key)}
                        className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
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
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E85D04] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D04F00] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === "login" ? "Log in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
