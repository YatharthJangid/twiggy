"use client";

import { useState } from "react";
import { Star, Flame, Plus, Ban, Clock } from "lucide-react";
import type { CatalogDish, CatalogRestaurant } from "@/lib/tool-parts";
import { FssaiMark, JainPill } from "@/components/FssaiMark";

interface RestaurantStripProps {
  restaurants: CatalogRestaurant[];
  onInspectMenu: (restaurant: CatalogRestaurant) => void;
}

export function RestaurantStrip({
  restaurants,
  onInspectMenu,
}: RestaurantStripProps) {
  if (restaurants.length === 0) return null;
  const visible = restaurants.slice(0, 8);

  return (
    <div className="strip-scroll -mx-1 my-2 flex gap-2.5 overflow-x-auto px-1 pb-1.5">
      {visible.map((r) => (
        <button
          key={r.id}
          type="button"
          onClick={() => onInspectMenu(r)}
          className="flex w-[210px] shrink-0 flex-col justify-between rounded-xl border border-[#E7E5E4] bg-[#FFFFFF] p-3 text-left transition-colors hover:border-[#D6D3D1]"
        >
          <div>
            <div className="flex items-start justify-between gap-2">
              <span className="truncate text-[13px] font-semibold text-[#1C1917]">
                {r.name}
              </span>
              {!r.is_open && (
                <span className="shrink-0 rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                  Closed
                </span>
              )}
            </div>
            <div className="mt-0.5 text-[11px] text-[#57534E]">{r.cuisine}</div>
          </div>

          <div className="mt-3 flex items-center justify-between font-mono text-[11px] text-[#57534E] tabular-nums">
            <span className="inline-flex items-center gap-0.5 text-[#1C1917]">
              <Star className="h-3 w-3 fill-[#E85D04] text-[#E85D04]" />
              {r.rating.toFixed(1)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {r.min_eta_minutes}m
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}

interface DishStripProps {
  restaurantName?: string;
  dishes: CatalogDish[];
  onAddDish: (dishId: string) => Promise<void>;
}

export function DishStrip({ restaurantName, dishes, onAddDish }: DishStripProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  if (dishes.length === 0) return null;

  // Prefer safe dishes first while keeping blocked items inspectable
  const sorted = [...dishes].sort((a, b) => {
    if (a.safe_for_user !== b.safe_for_user) return a.safe_for_user ? -1 : 1;
    return b.rating - a.rating;
  });
  const visible = sorted.slice(0, 12);

  const handleAdd = async (dish: CatalogDish) => {
    setBusyId(dish.id);
    setFeedback((prev) => {
      const next = { ...prev };
      delete next[dish.id];
      return next;
    });
    try {
      await onAddDish(dish.id);
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [dish.id]: err instanceof Error ? err.message : "Blocked by guardrail",
      }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="my-2">
      {restaurantName && (
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
          {restaurantName}
        </div>
      )}
      <div className="strip-scroll -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1.5">
        {visible.map((d) => {
          const blockedMsg = feedback[d.id];
          const isBlocked = !d.safe_for_user;
          return (
            <div
              key={d.id}
              className={`flex w-[212px] shrink-0 flex-col justify-between rounded-xl border bg-[#FFFFFF] p-3 ${
                isBlocked ? "border-[#E7E5E4] opacity-75" : "border-[#E7E5E4]"
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <FssaiMark vegType={d.veg_type} />
                  {d.jain_friendly && <JainPill />}
                  {d.spice_level > 0 && (
                    <span
                      className="ml-auto inline-flex items-center gap-0 text-[#E85D04]"
                      aria-label={`Spice level ${d.spice_level} of 5`}
                      title={`Spice ${d.spice_level}/5`}
                    >
                      {Array.from({ length: Math.min(d.spice_level, 5) }).map(
                        (_, i) => (
                          <Flame key={i} className="h-2.5 w-2.5 fill-[#E85D04]" />
                        )
                      )}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug text-[#1C1917]">
                  {d.name}
                </div>

                <div className="mt-1 flex items-center gap-2.5 font-mono text-[11px] text-[#57534E] tabular-nums">
                  <span className="inline-flex items-center gap-0.5 text-[#1C1917]">
                    <Star className="h-3 w-3 fill-[#E85D04] text-[#E85D04]" />
                    {d.rating.toFixed(1)}
                  </span>
                  <span>{d.eta_minutes}m</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="font-mono text-[13px] font-bold text-[#1C1917] tabular-nums">
                  ₹{d.price}
                </span>

                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => void handleAdd(d)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                    isBlocked
                      ? "bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]"
                      : "bg-[#F3F0EA] text-[#1C1917] hover:bg-[#E85D04] hover:text-white"
                  }`}
                >
                  {isBlocked ? (
                    <>
                      <Ban className="h-3 w-3" />
                      {d.blocked_reason === "ALLERGEN_VIOLATION"
                        ? "Allergen"
                        : "Diet"}
                    </>
                  ) : (
                    <>
                      <Plus className="h-3 w-3" />
                      {busyId === d.id ? "…" : "Add"}
                    </>
                  )}
                </button>
              </div>

              {blockedMsg && (
                <div className="mt-2 rounded bg-[#FFFBEB] px-2 py-1 text-[10px] font-medium leading-snug text-[#B45309]">
                  {blockedMsg}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
