"use client";

import { Check, Clock, XCircle, Ban } from "lucide-react";
import type { Order, OrderStatus } from "@/lib/api";

const ORDER_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: "PLACED", label: "Placed" },
  { status: "ACCEPTED", label: "Accepted" },
  { status: "PREPARING", label: "Preparing" },
  { status: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { status: "DELIVERED", label: "Delivered" },
];

function formatTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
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
  const pastOrders = recentOrders.filter((o) => o.id !== activeOrder?.id).slice(0, 4);

  return (
    <section className="border-t border-[#E7E5E4] px-5 py-5">
      {activeOrder ? (
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-[11px] font-semibold text-[#57534E] tabular-nums">
                {activeOrder.id}
              </div>
              <h3
                className="truncate text-sm font-bold text-[#1C1917]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {activeOrder.restaurant_name || activeOrder.restaurant_id}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono text-sm font-bold text-[#1C1917] tabular-nums">
                ₹{activeOrder.total_inr}
              </div>
              <div className="inline-flex items-center gap-1 font-mono text-[11px] text-[#57534E] tabular-nums">
                <Clock className="h-3 w-3" />
                {activeOrder.eta_minutes}m
              </div>
            </div>
          </div>

          {activeOrder.status === "CANCELLED" ? (
            <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#FFFBEB] px-3 py-2.5 text-xs font-semibold text-[#B45309]">
              <Ban className="h-4 w-4 shrink-0" />
              Order cancelled
            </div>
          ) : (
            <div className="mt-4 space-y-0">
              {ORDER_STEPS.map((step, idx) => {
                const currentIdx = ORDER_STEPS.findIndex(
                  (s) => s.status === activeOrder.status
                );
                const done = idx <= currentIdx;
                const isCurrent = idx === currentIdx;
                const hist = activeOrder.status_history?.find(
                  (h) => h.status === step.status
                );
                const isLast = idx === ORDER_STEPS.length - 1;

                return (
                  <div key={step.status} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          done
                            ? isCurrent && activeOrder.status !== "DELIVERED"
                              ? "border-[#E85D04] bg-[#E85D04] text-white"
                              : "border-[#15803D] bg-[#15803D] text-white"
                            : "border-[#D6D3D1] bg-[#FFFFFF]"
                        }`}
                      >
                        {done && <Check className="h-3 w-3 stroke-[2.5]" />}
                      </span>
                      {!isLast && (
                        <span
                          className={`h-6 w-[1.5px] ${
                            idx < currentIdx ? "bg-[#15803D]" : "bg-[#E7E5E4]"
                          }`}
                        />
                      )}
                    </div>
                    <div className="flex flex-1 items-start justify-between pb-3 pt-0.5">
                      <span
                        className={`text-xs ${
                          done
                            ? "font-semibold text-[#1C1917]"
                            : "font-normal text-[#57534E]"
                        }`}
                      >
                        {step.label}
                      </span>
                      {hist?.timestamp && (
                        <span className="font-mono text-[11px] text-[#57534E] tabular-nums">
                          {formatTime(hist.timestamp)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {(activeOrder.status === "PLACED" ||
            activeOrder.status === "ACCEPTED") && (
            <button
              type="button"
              disabled={cancellingId === activeOrder.id}
              onClick={() => onCancelOrder(activeOrder.id)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#E7E5E4] py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" />
              {cancellingId === activeOrder.id ? "Cancelling…" : "Cancel Order"}
            </button>
          )}
        </div>
      ) : (
        <div className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
          Orders
        </div>
      )}

      {pastOrders.length > 0 && (
        <div className={activeOrder ? "mt-5 border-t border-[#E7E5E4] pt-4" : "mt-3"}>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Recent
          </div>
          <div className="divide-y divide-[#E7E5E4]">
            {pastOrders.map((ord) => (
              <button
                key={ord.id}
                type="button"
                onClick={() => onSelectOrder(ord)}
                className="flex w-full items-center justify-between py-2 text-left transition-colors hover:bg-[#FAF8F5]"
              >
                <div className="min-w-0 pr-2">
                  <div className="truncate text-xs font-medium text-[#1C1917]">
                    {ord.restaurant_name || ord.restaurant_id}
                  </div>
                  <div className="font-mono text-[10px] text-[#57534E] tabular-nums">
                    {ord.status}
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold text-[#1C1917] tabular-nums shrink-0">
                  ₹{ord.total_inr}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
