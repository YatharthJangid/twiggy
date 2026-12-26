"use client";

import { useState } from "react";
import { Clock, Ban, ChevronDown, ChevronUp, Check } from "lucide-react";
import type { Order, OrderStatus } from "@/lib/api";

const ORDER_STEPS: Array<{ status: OrderStatus; label: string; headline: string }> = [
  { status: "PLACED", label: "Placed", headline: "Order placed" },
  { status: "ACCEPTED", label: "Accepted", headline: "Restaurant accepted" },
  { status: "PREPARING", label: "Preparing", headline: "Preparing your order" },
  { status: "OUT_FOR_DELIVERY", label: "On the way", headline: "On the way to you" },
  { status: "DELIVERED", label: "Delivered", headline: "Delivered" },
];

export function getStatusHeadline(status: OrderStatus): string {
  if (status === "CANCELLED") return "Order cancelled";
  return ORDER_STEPS.find((s) => s.status === status)?.headline || status;
}

export function formatIstTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

interface OrderTrackerProps {
  activeOrder: Order | null;
  recentOrders: Order[];
  cancellingId: string | null;
  onCancelOrder: (orderId: string) => void;
  onSelectOrder: (order: Order) => void;
}

export function OrderTracker({
  activeOrder,
  recentOrders,
  cancellingId,
  onCancelOrder,
  onSelectOrder,
}: OrderTrackerProps) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);

  const pastOrders = recentOrders
    .filter((o) => o.id !== activeOrder?.id)
    .slice(0, 5);

  if (!activeOrder && pastOrders.length === 0) return null;

  const currentIdx = activeOrder
    ? ORDER_STEPS.findIndex((s) => s.status === activeOrder.status)
    : -1;

  return (
    <section className="border-t border-[#EEEEEE] px-6 py-5">
      {activeOrder && (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#05944F]">
                {activeOrder.status === "CANCELLED"
                  ? "Cancelled"
                  : activeOrder.status === "DELIVERED"
                    ? "Completed"
                    : "Live order"}
              </div>
              <h3
                className="mt-0.5 text-[20px] font-bold leading-tight tracking-[-0.025em] text-[#000000]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {getStatusHeadline(activeOrder.status)}
              </h3>
              <div className="mt-1 truncate text-[13px] text-[#545454]">
                {activeOrder.restaurant_name || activeOrder.restaurant_id}
              </div>
            </div>

            <div className="shrink-0 text-right">
              {activeOrder.status !== "CANCELLED" &&
                activeOrder.status !== "DELIVERED" && (
                  <div className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F6] px-2.5 py-1 text-[12px] font-semibold text-[#000000] tabular-nums">
                    <Clock className="h-3 w-3 text-[#545454]" />
                    {activeOrder.eta_minutes} min
                  </div>
                )}
              <div className="mt-1 text-[14px] font-semibold text-[#000000] tabular-nums">
                ₹{activeOrder.total_inr}
              </div>
            </div>
          </div>

          {activeOrder.status === "CANCELLED" ? (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#E11900]">
              <Ban className="h-4 w-4 shrink-0" />
              This order was cancelled
            </div>
          ) : (
            <div className="mt-4">
              <div
                className="grid grid-cols-5 gap-1.5"
                role="progressbar"
                aria-valuenow={currentIdx + 1}
                aria-valuemin={1}
                aria-valuemax={5}
              >
                {ORDER_STEPS.map((step, idx) => {
                  const done = idx <= currentIdx;
                  const active =
                    idx === currentIdx && activeOrder.status !== "DELIVERED";
                  return (
                    <span
                      key={step.status}
                      className={`h-1.5 rounded-full transition-colors duration-300 ${
                        done
                          ? active
                            ? "animate-pulse bg-[#05944F]"
                            : "bg-[#05944F]"
                          : "bg-[#EEEEEE]"
                      }`}
                    />
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setStepsOpen((v) => !v)}
                className="mt-3 flex w-full items-center justify-between text-[12px] font-medium text-[#545454] transition-colors hover:text-[#000000]"
              >
                <span>
                  Step {Math.max(1, currentIdx + 1)} of {ORDER_STEPS.length} ·{" "}
                  {ORDER_STEPS[Math.max(0, currentIdx)]?.label}
                </span>
                {stepsOpen ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {stepsOpen && (
                <div className="mt-2.5 space-y-2 border-t border-[#EEEEEE] pt-3">
                  {ORDER_STEPS.map((step, idx) => {
                    const done = idx <= currentIdx;
                    const hist = activeOrder.status_history?.find(
                      (h) => h.status === step.status
                    );
                    return (
                      <div
                        key={step.status}
                        className="flex items-center justify-between text-[12.5px]"
                      >
                        <span
                          className={`inline-flex items-center gap-2 ${
                            done
                              ? "font-semibold text-[#000000]"
                              : "text-[#545454]"
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full ${
                              done
                                ? "bg-[#05944F] text-[#FFFFFF]"
                                : "bg-[#EEEEEE]"
                            }`}
                          >
                            {done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                          </span>
                          {step.label}
                        </span>
                        <span className="text-[11.5px] text-[#545454] tabular-nums">
                          {hist?.timestamp ? formatIstTime(hist.timestamp) : "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {(activeOrder.status === "PLACED" ||
            activeOrder.status === "ACCEPTED") && (
            <button
              type="button"
              disabled={cancellingId === activeOrder.id}
              onClick={() => onCancelOrder(activeOrder.id)}
              className="mt-4 w-full rounded-full bg-[#F6F6F6] py-2.5 text-[13px] font-semibold text-[#E11900] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
            >
              {cancellingId === activeOrder.id ? "Cancelling…" : "Cancel order"}
            </button>
          )}
        </div>
      )}

      {pastOrders.length > 0 && (
        <div className={activeOrder ? "mt-5 border-t border-[#EEEEEE] pt-4" : ""}>
          <button
            type="button"
            onClick={() => setRecentOpen((v) => !v)}
            className="flex w-full items-center justify-between text-[12px] font-semibold uppercase tracking-wider text-[#545454] hover:text-[#000000]"
          >
            <span>Past orders ({pastOrders.length})</span>
            {recentOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {recentOpen && (
            <div className="mt-2 divide-y divide-[#EEEEEE]">
              {pastOrders.map((ord) => (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onSelectOrder(ord)}
                  className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:bg-[#F6F6F6]/60"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-[13px] font-semibold text-[#000000]">
                      {ord.restaurant_name || ord.restaurant_id}
                    </div>
                    <div className="text-[11.5px] text-[#545454]">
                      {getStatusHeadline(ord.status)}
                    </div>
                  </div>
                  <span className="shrink-0 text-[13px] font-semibold text-[#000000] tabular-nums">
                    ₹{ord.total_inr}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
