"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Star, Clock, Users, Loader2 } from "lucide-react";
import { getRestaurantMenu, type MenuResponse } from "@/lib/api";
import { useApp } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { DishGrid } from "@/components/InlineCatalogStrip";
import { CartPanel } from "@/components/CartPanel";
import { OrderTracker } from "@/components/OrderTracker";

function RestaurantMenuContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const restaurantId = params.id;
  const {
    token,
    cart,
    busyDishId,
    activeOrder,
    recentOrders,
    cancellingId,
    setSelectedOrderId,
    addDishToCart,
    updateCartItemQty,
    cancelActiveOrder,
    startGroupOrder,
  } = useApp();

  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [filter, setFilter] = useState<"all" | "safe" | "veg" | "spicy">("all");
  const [groupBusy, setGroupBusy] = useState(false);

  const loading = !menu || menu.restaurant.id !== restaurantId;

  useEffect(() => {
    if (!token || !restaurantId) return;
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

  const handleGroup = async () => {
    if (!menu?.restaurant.is_open) return;
    setGroupBusy(true);
    try {
      await startGroupOrder(menu.restaurant.id, cart?.restaurant_id === menu.restaurant.id);
    } finally {
      setGroupBusy(false);
    }
  };

  return (
    <div className="flex flex-1">
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-[780px]">
          <Link
            href="/browse"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F6F6] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#000000] transition-colors hover:bg-[#EEEEEE]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Browse
          </Link>

          {loading || !menu ? (
            <div className="mt-16 flex items-center justify-center gap-2 text-[14px] text-[#545454]">
              <Loader2 className="h-4 w-4 animate-spin text-[#000000]" />
              Loading menu…
            </div>
          ) : (
            <>
              <div className="mt-5 flex flex-col gap-4 border-b border-[#EEEEEE] pb-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h1
                      className="text-[28px] font-bold tracking-[-0.03em] text-[#000000]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {menu.restaurant.name}
                    </h1>
                    {!menu.restaurant.is_open && (
                      <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#B45309]">
                        Closed
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13.5px] text-[#545454] tabular-nums">
                    <span>{menu.restaurant.cuisine}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                      <Star className="h-3.5 w-3.5 fill-[#111111] text-[#111111]" />
                      {menu.restaurant.rating.toFixed(1)}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {menu.restaurant.min_eta_minutes}–
                      {menu.restaurant.min_eta_minutes + 8} min
                    </span>
                    <span>·</span>
                    <span>{menu.restaurant.open_hours}</span>
                  </div>
                  <p className="mt-2 text-[13px] text-[#545454]">
                    {menu.restaurant.description_sanitized}
                  </p>
                </div>

                {menu.restaurant.is_open && (
                  <button
                    type="button"
                    disabled={groupBusy}
                    onClick={() => void handleGroup()}
                    className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#F6F6F6] px-4 py-2.5 text-[13px] font-semibold text-[#000000] transition-colors hover:bg-[#EEEEEE] disabled:opacity-50"
                  >
                    {groupBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Users className="h-4 w-4" />
                    )}
                    Start Group Order
                  </button>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {(
                  [
                    { id: "all", label: `All (${menu.dishes.length})` },
                    { id: "safe", label: "Safe for me" },
                    { id: "veg", label: "Veg" },
                    { id: "spicy", label: "Spicy" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors ${
                      filter === f.id
                        ? "bg-[#000000] text-[#FFFFFF]"
                        : "bg-[#F6F6F6] text-[#545454] hover:bg-[#EEEEEE] hover:text-[#000000]"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="mt-4">
                <DishGrid
                  dishes={filtered}
                  cart={cart}
                  initialShowAll
                  onAddDish={async (dishId, opts) => {
                    await addDishToCart(dishId, opts);
                  }}
                  onUpdateQty={updateCartItemQty}
                />
              </div>
            </>
          )}
        </div>
      </main>

      <aside className="hidden w-[360px] shrink-0 border-l border-[#EEEEEE] bg-[#FFFFFF] lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-56px)] lg:overflow-y-auto">
        <CartPanel
          cart={cart}
          busyDishId={busyDishId}
          onUpdateQty={(dishId, qty) => void updateCartItemQty(dishId, qty)}
          onPreviewOrder={() => router.push("/")}
          onStartGroupOrder={
            cart?.restaurant_id
              ? async () => {
                  await startGroupOrder(cart.restaurant_id!, true);
                }
              : undefined
          }
        />
        <OrderTracker
          activeOrder={activeOrder}
          recentOrders={recentOrders}
          cancellingId={cancellingId}
          onCancelOrder={(id) => void cancelActiveOrder(id)}
          onSelectOrder={(ord) => setSelectedOrderId(ord.id)}
        />
      </aside>
    </div>
  );
}

export default function RestaurantPage() {
  return (
    <AppShell>
      <RestaurantMenuContent />
    </AppShell>
  );
}
