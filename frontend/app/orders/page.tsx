"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Clock, Check, Ban, Loader2 } from "lucide-react";
import type { Order, OrderStatus } from "@/lib/api";
import { useApp } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { formatIstTime, getStatusHeadline } from "@/components/OrderTracker";

const STAGES: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

function OrdersContent() {
  const router = useRouter();
  const { recentOrders, cancellingId, cancelActiveOrder, reorderPastOrder } =
    useApp();
  const [reorderingId, setReorderingId] = useState<string | null>(null);

  const activeOrders = recentOrders.filter(
    (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
  );
  const pastOrders = recentOrders.filter(
    (o) => o.status === "DELIVERED" || o.status === "CANCELLED"
  );

  const handleReorder = async (order: Order) => {
    setReorderingId(order.id);
    try {
      await reorderPastOrder(order);
      router.push("/");
    } finally {
      setReorderingId(null);
    }
  };

  return (
    <main className="mx-auto w-full max-w-[820px] flex-1 px-4 py-8 lg:px-6">
      <h1
        className="text-[30px] font-bold tracking-[-0.03em] text-[#000000]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Orders
      </h1>

      {recentOrders.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-[#F6F6F6] px-6 py-14 text-center">
          <div
            className="text-[17px] font-bold text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            No orders yet
          </div>
          <p className="mt-1 text-[13.5px] text-[#545454]">
            Once you place an order, live delivery progress appears right here.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {activeOrders.length > 0 && (
            <section>
              <div className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-[#05944F]">
                Active now
              </div>
              <div className="space-y-4">
                {activeOrders.map((order) => {
                  const idx = STAGES.indexOf(order.status);
                  return (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-[#E2E2E2] bg-[#FFFFFF] p-6"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2
                            className="text-[22px] font-bold tracking-[-0.025em] text-[#000000]"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {getStatusHeadline(order.status)}
                          </h2>
                          <div className="mt-1 text-[14px] text-[#545454]">
                            {order.restaurant_name || order.restaurant_id} ·{" "}
                            {order.delivery_address}
                          </div>
                        </div>
                        <div className="shrink-0 text-right tabular-nums">
                          <div className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F6] px-3 py-1 text-[12.5px] font-semibold text-[#000000]">
                            <Clock className="h-3.5 w-3.5 text-[#545454]" />
                            {order.eta_minutes} min
                          </div>
                          <div className="mt-1.5 text-[16px] font-bold text-[#000000]">
                            ₹{order.total_inr}
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-5 gap-2">
                        {STAGES.map((stage, sIdx) => {
                          const done = sIdx <= idx;
                          const live = sIdx === idx;
                          return (
                            <span
                              key={stage}
                              className={`h-2 rounded-full transition-colors ${
                                done
                                  ? live
                                    ? "animate-pulse bg-[#05944F]"
                                    : "bg-[#05944F]"
                                  : "bg-[#EEEEEE]"
                              }`}
                            />
                          );
                        })}
                      </div>

                      <div className="mt-4 divide-y divide-[#F3F3F3] border-t border-[#EEEEEE] pt-2">
                        {order.items.map((item) => (
                          <div
                            key={item.dish_id}
                            className="flex items-center justify-between py-2 text-[13.5px]"
                          >
                            <span>
                              <span className="mr-2 font-semibold text-[#545454] tabular-nums">
                                {item.quantity}×
                              </span>
                              {item.dish_name}
                            </span>
                            <span className="font-medium tabular-nums">
                              ₹{item.unit_price * item.quantity}
                            </span>
                          </div>
                        ))}
                      </div>

                      {(order.status === "PLACED" ||
                        order.status === "ACCEPTED") && (
                        <button
                          type="button"
                          disabled={cancellingId === order.id}
                          onClick={() => void cancelActiveOrder(order.id)}
                          className="mt-4 rounded-full bg-[#F6F6F6] px-5 py-2 text-[13px] font-semibold text-[#E11900] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
                        >
                          {cancellingId === order.id
                            ? "Cancelling…"
                            : "Cancel order"}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {pastOrders.length > 0 && (
            <section>
              <div className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-[#545454]">
                Past orders
              </div>
              <div className="space-y-3">
                {pastOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3
                            className="text-[17px] font-bold text-[#000000]"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {order.restaurant_name || order.restaurant_id}
                          </h3>
                          {order.status === "DELIVERED" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F5EC] px-2 py-0.5 text-[11px] font-semibold text-[#05944F]">
                              <Check className="h-3 w-3" />
                              Delivered
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-semibold text-[#E11900]">
                              <Ban className="h-3 w-3" />
                              Cancelled
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[12.5px] text-[#545454] tabular-nums">
                          {formatIstTime(order.created_at)}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-[16px] font-bold text-[#000000] tabular-nums">
                          ₹{order.total_inr}
                        </div>
                        <button
                          type="button"
                          disabled={reorderingId === order.id}
                          onClick={() => void handleReorder(order)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#F6F6F6] px-3.5 py-1.5 text-[12px] font-semibold text-[#000000] transition-colors hover:bg-[#000000] hover:text-[#FFFFFF] disabled:opacity-50"
                        >
                          {reorderingId === order.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <RotateCcw className="h-3 w-3" />
                          )}
                          Reorder
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-[#F3F3F3] pt-3 text-[13px] text-[#545454]">
                      {order.items
                        .map((i) => `${i.quantity}× ${i.dish_name}`)
                        .join(" · ")}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

export default function OrdersPage() {
  return (
    <AppShell>
      <OrdersContent />
    </AppShell>
  );
}
