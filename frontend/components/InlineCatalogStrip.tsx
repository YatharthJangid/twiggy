"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Star, Flame, Plus, Minus, Ban, X, Loader2 } from "lucide-react";
import {
  ApiError,
  getRestaurantMenu,
  type Cart,
  type MenuResponse,
} from "@/lib/api";
import type { CatalogDish, CatalogRestaurant } from "@/lib/tool-parts";
import { FssaiMark, JainPill } from "@/components/FssaiMark";

interface RestaurantGridProps {
  restaurants: CatalogRestaurant[];
  activeRestaurantId?: string | null;
  onSelectRestaurant: (restaurant: CatalogRestaurant) => void;
}

export function RestaurantGrid({
  restaurants,
  activeRestaurantId,
  onSelectRestaurant,
}: RestaurantGridProps) {
  const [showAll, setShowAll] = useState(false);
  if (restaurants.length === 0) return null;

  const visible = showAll ? restaurants : restaurants.slice(0, 6);
  const remaining = restaurants.length - visible.length;

  return (
    <div className="my-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((r) => {
          const isSelected = activeRestaurantId === r.id;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRestaurant(r)}
              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? "border-[#000000] bg-[#FAFAFA]"
                  : "border-[#EEEEEE] bg-[#FFFFFF] hover:border-[#D4D4D4] hover:bg-[#FAFAFA]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="truncate text-[15px] font-bold tracking-[-0.015em] text-[#000000]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {r.name}
                  </span>
                  {!r.is_open && (
                    <span className="shrink-0 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10.5px] font-semibold text-[#B45309]">
                      Closed
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[13px] text-[#545454]">{r.cuisine}</div>
              </div>

              <div className="mt-3 flex items-center gap-1.5 text-[12.5px] text-[#545454] tabular-nums">
                <span className="inline-flex items-center gap-1 font-medium text-[#111111]">
                  <Star className="h-3 w-3 fill-[#111111] text-[#111111]" />
                  {r.rating.toFixed(1)}
                </span>
                <span>·</span>
                <span>
                  {r.min_eta_minutes}–{r.min_eta_minutes + 8} min
                </span>
                <span>·</span>
                <span>{"₹".repeat(Math.min(Math.max(r.price_band || 2, 1), 3))}</span>
              </div>
            </button>
          );
        })}
      </div>

      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-3 rounded-full bg-[#F6F6F6] px-4 py-2 text-[12.5px] font-semibold text-[#000000] transition-colors hover:bg-[#EEEEEE]"
        >
          Show all {restaurants.length} restaurants
        </button>
      )}
    </div>
  );
}

interface DishGridProps {
  restaurantName?: string;
  dishes: CatalogDish[];
  cart: Cart | null;
  onAddDish: (dishId: string, opts?: { clearExisting?: boolean }) => Promise<void>;
  onUpdateQty: (dishId: string, nextQty: number) => Promise<void>;
  initialShowAll?: boolean;
}

interface ReplacePromptState {
  dishId: string;
  newRestaurantName: string;
  oldRestaurantName: string;
}

export function DishGrid({
  restaurantName,
  dishes,
  cart,
  onAddDish,
  onUpdateQty,
  initialShowAll = false,
}: DishGridProps) {
  const [showAll, setShowAll] = useState(initialShowAll);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [replacePrompt, setReplacePrompt] = useState<ReplacePromptState | null>(
    null
  );

  if (dishes.length === 0) {
    return (
      <div className="my-3 rounded-2xl bg-[#F6F6F6] px-4 py-6 text-center text-[13px] text-[#545454]">
        No dishes match this filter.
      </div>
    );
  }

  const sorted = [...dishes].sort((a, b) => {
    if (a.safe_for_user !== b.safe_for_user) return a.safe_for_user ? -1 : 1;
    return b.rating - a.rating;
  });
  const visible = showAll ? sorted : sorted.slice(0, 6);
  const remaining = sorted.length - visible.length;

  const qtyByDish = new Map<string, number>();
  for (const item of cart?.items || []) {
    qtyByDish.set(item.dish_id, item.quantity);
  }

  const handleAdd = async (dish: CatalogDish, clearExisting = false) => {
    setBusyId(dish.id);
    setFeedback((prev) => {
      const next = { ...prev };
      delete next[dish.id];
      return next;
    });
    try {
      await onAddDish(dish.id, { clearExisting });
      if (clearExisting) setReplacePrompt(null);
    } catch (err) {
      if (err instanceof ApiError && err.code === "DIFFERENT_RESTAURANT") {
        setReplacePrompt({
          dishId: dish.id,
          newRestaurantName: restaurantName || "this restaurant",
          oldRestaurantName: cart?.restaurant_name || "another restaurant",
        });
        return;
      }
      const friendly =
        err instanceof ApiError && err.code === "RESTAURANT_CLOSED"
          ? "This restaurant is currently closed."
          : err instanceof ApiError && err.code === "ALLERGEN_VIOLATION"
            ? "Contains a restricted allergen."
            : err instanceof ApiError && err.code === "DIET_VIOLATION"
              ? "Doesn't match your dietary preferences."
              : err instanceof Error
                ? err.message
                : "Could not add this item.";
      setFeedback((prev) => ({ ...prev, [dish.id]: friendly }));
    } finally {
      setBusyId(null);
    }
  };

  const handleStep = async (dishId: string, nextQty: number) => {
    setBusyId(dishId);
    try {
      await onUpdateQty(dishId, nextQty);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="my-2.5">
      {restaurantName && (
        <div
          className="mb-2.5 text-[14.5px] font-bold tracking-[-0.015em] text-[#000000]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {restaurantName}
        </div>
      )}

      <AnimatePresence initial={false}>
        {replacePrompt && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="mb-3 flex flex-col gap-3 rounded-2xl border border-[#E2E2E2] bg-[#F6F6F6] p-4 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-[#000000]">
                Start a new basket from {replacePrompt.newRestaurantName}?
              </div>
              <div className="mt-0.5 text-[12.5px] text-[#545454]">
                Your current basket has items from {replacePrompt.oldRestaurantName}.
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setReplacePrompt(null)}
                className="rounded-full bg-[#EEEEEE] px-3.5 py-2 text-[12.5px] font-semibold text-[#000000] transition-colors hover:bg-[#E2E2E2]"
              >
                Keep current
              </button>
              <button
                type="button"
                disabled={busyId === replacePrompt.dishId}
                onClick={() => {
                  const target = dishes.find((d) => d.id === replacePrompt.dishId);
                  if (target) void handleAdd(target, true);
                }}
                className="rounded-full bg-[#000000] px-3.5 py-2 text-[12.5px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
              >
                {busyId === replacePrompt.dishId ? "Replacing…" : "Replace basket"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {visible.map((d) => {
          const qtyInCart = qtyByDish.get(d.id) ?? 0;
          const blockedMsg = feedback[d.id];
          const isBlocked = !d.safe_for_user;
          const busy = busyId === d.id;

          return (
            <div
              key={d.id}
              className={`flex h-full flex-col justify-between rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-4 transition-colors ${
                isBlocked ? "opacity-65" : "hover:border-black/20"
              }`}
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <FssaiMark vegType={d.veg_type} />
                  {d.jain_friendly && <JainPill />}
                </div>

                <div
                  className="mt-2 line-clamp-2 text-[15.5px] font-semibold leading-snug tracking-[-0.015em] text-[#000000]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {d.name}
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#545454] tabular-nums">
                  <span className="inline-flex items-center gap-0.5 font-medium text-[#111111]">
                    <Star className="h-3 w-3 fill-[#111111] text-[#111111]" />
                    {d.rating.toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>{d.eta_minutes} min</span>
                  {d.spice_level > 0 && (
                    <>
                      <span>·</span>
                      <span
                        className="inline-flex items-center"
                        aria-label={`Spice level ${d.spice_level} of 5`}
                        title={`Spice ${d.spice_level}/5`}
                      >
                        {Array.from({ length: Math.min(d.spice_level, 3) }).map(
                          (_, i) => (
                            <Flame
                              key={i}
                              className="h-3 w-3 fill-[#D97706] text-[#D97706]"
                            />
                          )
                        )}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold text-[#000000] tabular-nums">
                  ₹{d.price}
                </span>

                <motion.div layout transition={{ duration: 0.18 }}>
                  {qtyInCart > 0 ? (
                    <div className="inline-flex items-center rounded-full bg-[#000000] text-[#FFFFFF]">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStep(d.id, qtyInCart - 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
                        aria-label={`Decrease quantity of ${d.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-5 text-center text-[12.5px] font-semibold tabular-nums">
                        {qtyInCart}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleStep(d.id, qtyInCart + 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
                        aria-label={`Increase quantity of ${d.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : isBlocked ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAdd(d)}
                      title={d.blocked_detail || "Restricted by your dietary profile"}
                      className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-3 py-1.5 text-[11.5px] font-semibold text-[#B45309] transition-colors hover:bg-[#FDE68A]"
                    >
                      <Ban className="h-3 w-3" />
                      {d.blocked_reason === "ALLERGEN_VIOLATION"
                        ? "Allergen"
                        : "Restricted"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAdd(d)}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EEEEEE] bg-[#F6F6F6] text-[#000000] transition-colors hover:bg-[#000000] hover:text-[#FFFFFF] disabled:opacity-50"
                      aria-label={`Add ${d.name}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </motion.div>
              </div>

              {blockedMsg && (
                <div className="mt-2.5 rounded-lg bg-[#FEF3C7] px-2.5 py-1.5 text-[11.5px] font-medium leading-snug text-[#B45309]">
                  {blockedMsg}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {remaining > 0 && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="mt-3 rounded-full bg-[#F6F6F6] px-4 py-2 text-[12.5px] font-semibold text-[#000000] transition-colors hover:bg-[#EEEEEE]"
        >
          Show all {sorted.length} dishes
        </button>
      )}
    </div>
  );
}

/**
 * Inline live restaurant menu expanded directly inside Genie chat (zero LLM wait).
 */
export function InlineMenuPanel({
  token,
  restaurantId,
  cart,
  onClose,
  onAddDish,
  onUpdateQty,
}: {
  token: string;
  restaurantId: string;
  cart: Cart | null;
  onClose: () => void;
  onAddDish: (dishId: string, opts?: { clearExisting?: boolean }) => Promise<void>;
  onUpdateQty: (dishId: string, nextQty: number) => Promise<void>;
}) {
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [filter, setFilter] = useState<"safe" | "all" | "veg" | "spicy">("safe");

  const loading = !menu || menu.restaurant.id !== restaurantId;

  useEffect(() => {
    let active = true;
    getRestaurantMenu(token, restaurantId, false)
      .then((res) => {
        if (active) setMenu(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, restaurantId]);

  const filtered = (menu?.dishes || []).filter((d) => {
    if (filter === "safe") return d.safe_for_user;
    if (filter === "veg") return d.veg_type === "veg";
    if (filter === "spicy") return d.spice_level >= 3;
    return true;
  });

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="my-3 overflow-hidden"
    >
      <div className="rounded-2xl border border-[#E2E2E2] bg-[#FFFFFF] p-4 sm:p-5">
        {loading || !menu ? (
          <div className="flex items-center justify-center gap-2 py-8 text-[13px] text-[#545454]">
            <Loader2 className="h-4 w-4 animate-spin text-[#000000]" />
            Loading menu…
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-[#EEEEEE] pb-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3
                    className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#000000]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {menu.restaurant.name}
                  </h3>
                  {!menu.restaurant.is_open && (
                    <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#B45309]">
                      Closed
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[13px] text-[#545454] tabular-nums">
                  <span>{menu.restaurant.cuisine}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 font-medium text-[#111111]">
                    <Star className="h-3 w-3 fill-[#111111] text-[#111111]" />
                    {menu.restaurant.rating.toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>{menu.restaurant.min_eta_minutes} min</span>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F6F6F6] text-[#000000] transition-colors hover:bg-[#EEEEEE]"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: "safe", label: "Safe for me" },
                  { id: "veg", label: "Veg" },
                  { id: "spicy", label: "Spicy" },
                  { id: "all", label: "All dishes" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold transition-colors ${
                    filter === f.id
                      ? "bg-[#000000] text-[#FFFFFF]"
                      : "bg-[#F6F6F6] text-[#545454] hover:bg-[#EEEEEE] hover:text-[#000000]"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="mt-3">
              <DishGrid
                dishes={filtered}
                cart={cart}
                onAddDish={onAddDish}
                onUpdateQty={onUpdateQty}
              />
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
