"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Star, Clock, Loader2 } from "lucide-react";
import { searchRestaurants, type RestaurantSummary } from "@/lib/api";
import { useApp } from "@/lib/store";
import { AppShell } from "@/components/AppShell";

const CUISINES = [
  "All",
  "South Indian",
  "North Indian",
  "Biryani",
  "Chinese",
  "Street Food",
  "Healthy",
  "Seafood",
  "Desserts",
] as const;

function BrowseContent() {
  const { token, profile } = useApp();
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState<string>("All");
  const [under300, setUnder300] = useState(false);
  const [fast30, setFast30] = useState(false);
  const [topRated, setTopRated] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !profile) return;
    let active = true;
    const handle = setTimeout(() => {
      setLoading(true);
      searchRestaurants(token, {
        city: profile.city,
        cuisine: cuisine === "All" ? "" : cuisine,
        query: query.trim(),
        max_price: under300 ? 300 : undefined,
        max_eta_minutes: fast30 ? 30 : undefined,
        min_rating: topRated ? 4.5 : undefined,
        open_only: !showClosed,
        limit: 40,
      })
        .then((res) => {
          if (active) setRestaurants(res.restaurants || []);
        })
        .catch(() => {
          if (active) setRestaurants([]);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [token, profile, query, cuisine, under300, fast30, topRated, showClosed]);

  if (!profile) return null;

  return (
    <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 py-8 lg:px-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1
            className="text-[30px] font-bold tracking-[-0.03em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Browse in {profile.city}
          </h1>
        </div>

        <div className="relative w-full sm:w-[320px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#545454]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search restaurants or dishes…"
            className="w-full rounded-full border border-[#EEEEEE] bg-[#F6F6F6] py-2.5 pl-10 pr-4 text-[14px] text-[#000000] placeholder:text-[#545454] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>
      </div>

      {/* Horizontal Cuisine Pills */}
      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1">
        {CUISINES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCuisine(c)}
            className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
              cuisine === c
                ? "bg-[#000000] text-[#FFFFFF]"
                : "bg-[#F6F6F6] text-[#000000] hover:bg-[#EEEEEE]"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Quick Filter Pills */}
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          { label: "Under ₹300", active: under300, toggle: () => setUnder300((v) => !v) },
          { label: "≤ 30 min", active: fast30, toggle: () => setFast30((v) => !v) },
          { label: "4.5+ ★", active: topRated, toggle: () => setTopRated((v) => !v) },
          { label: "Show closed", active: showClosed, toggle: () => setShowClosed((v) => !v) },
        ].map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={f.toggle}
            className={`rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
              f.active
                ? "border-[#000000] bg-[#000000] text-[#FFFFFF]"
                : "border-[#EEEEEE] bg-[#FFFFFF] text-[#545454] hover:border-[#D4D4D4] hover:text-[#000000]"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* 3-Column Storefront Grid */}
      {loading ? (
        <div className="mt-16 flex items-center justify-center gap-2 text-[14px] text-[#545454]">
          <Loader2 className="h-4 w-4 animate-spin text-[#000000]" />
          Loading restaurants…
        </div>
      ) : restaurants.length === 0 ? (
        <div className="mt-12 rounded-2xl bg-[#F6F6F6] px-6 py-12 text-center">
          <div
            className="text-[17px] font-bold text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            No matching restaurants
          </div>
          <p className="mt-1 text-[13.5px] text-[#545454]">
            Try loosening your price, ETA, or cuisine filters.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <Link
              key={r.id}
              href={`/restaurant/${r.id}`}
              className={`flex flex-col justify-between rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-4 transition-colors hover:border-black/20 ${
                !r.is_open ? "opacity-60" : ""
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2
                    className="truncate text-[17px] font-bold tracking-[-0.02em] text-[#000000]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {r.name}
                  </h2>
                  {!r.is_open && (
                    <span className="shrink-0 rounded-full bg-[#EEEEEE] px-2.5 py-0.5 text-[11px] font-semibold text-[#545454]">
                      Closed
                    </span>
                  )}
                </div>

                <div className="mt-1 text-[13.5px] text-[#545454]">
                  {r.cuisine} · {"₹".repeat(Math.min(Math.max(r.price_band || 2, 1), 3))}
                </div>

                <p className="mt-2 line-clamp-2 text-[12.5px] leading-relaxed text-[#545454]">
                  {r.description_sanitized}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#F3F3F3] pt-3 text-[13px] tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                  <Star className="h-3.5 w-3.5 fill-[#111111] text-[#111111]" />
                  {r.rating.toFixed(1)}
                </span>
                <span className="inline-flex items-center gap-1 text-[#545454]">
                  <Clock className="h-3.5 w-3.5" />
                  {r.min_eta_minutes}–{r.min_eta_minutes + 8} min
                </span>
                <span className="text-[12px] font-medium text-[#05944F]">
                  {r.safe_dish_count} safe
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}

export default function BrowsePage() {
  return (
    <AppShell>
      <BrowseContent />
    </AppShell>
  );
}
