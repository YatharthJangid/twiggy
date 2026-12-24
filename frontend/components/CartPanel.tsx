"use client";

import { useState } from "react";
import { Minus, Plus, ShoppingBag, Clock, AlertTriangle } from "lucide-react";
import type { Cart } from "@/lib/api";
import { FssaiMark, JainPill } from "@/components/FssaiMark";

interface CartPanelProps {
  cart: Cart | null;
  busyDishId: string | null;
  onUpdateQty: (dishId: string, nextQty: number) => void;
  onPreviewOrder: () => void;
}

export function CartPanel({
  cart,
  busyDishId,
  onUpdateQty,
  onPreviewOrder,
}: CartPanelProps) {
  const [confirmingEmpty] = useState(false);

  if (!cart || cart.items.length === 0) {
    return (
      <section className="px-5 py-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#57534E]">
          <ShoppingBag className="h-3.5 w-3.5" />
          Cart
        </div>
        <div className="mt-4 rounded-xl bg-[#F3F0EA] px-4 py-6 text-center text-sm text-[#57534E]">
          Empty
        </div>
      </section>
    );
  }

  return (
    <section className="px-5 py-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-3.5 w-3.5 text-[#1C1917]" />
          <h2
            className="text-sm font-bold text-[#1C1917]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {cart.restaurant_name || cart.restaurant_id}
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 font-mono text-xs text-[#57534E] tabular-nums">
          <Clock className="h-3 w-3" />
          {cart.eta_minutes} min
        </span>
      </div>

      {/* Line items — flat hairline dividers (no nested cards) */}
      <div className="mt-3 divide-y divide-[#E7E5E4] border-y border-[#E7E5E4]">
        {cart.items.map((item) => {
          const busy = busyDishId === item.dish_id;
          return (
            <div
              key={item.dish_id}
              className="flex items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <FssaiMark vegType={item.veg_type} />
                  <span className="truncate text-[13px] font-medium text-[#1C1917]">
                    {item.name}
                  </span>
                  {item.jain_friendly && <JainPill />}
                </div>
                <div className="mt-0.5 pl-5 font-mono text-[11px] text-[#57534E] tabular-nums">
                  ₹{item.unit_price}
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="inline-flex items-center rounded-lg border border-[#E7E5E4] bg-[#FAF8F5]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                    className="flex h-7 w-7 items-center justify-center text-[#57534E] hover:text-[#1C1917] disabled:opacity-40"
                    aria-label={`Decrease quantity of ${item.name}`}
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="w-6 text-center font-mono text-xs font-semibold text-[#1C1917] tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                    className="flex h-7 w-7 items-center justify-center text-[#57534E] hover:text-[#1C1917] disabled:opacity-40"
                    aria-label={`Increase quantity of ${item.name}`}
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>

                <span className="w-14 text-right font-mono text-[13px] font-semibold text-[#1C1917] tabular-nums">
                  ₹{item.line_total_inr}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Budget / High-value alerts */}
      {(cart.total_inr > 2000 || cart.exceeds_budget) && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#B45309]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="font-mono tabular-nums">
            {cart.total_inr > 2000
              ? `Exceeds ₹2,000 · requires double confirmation`
              : `Exceeds ₹${cart.default_budget} budget`}
          </span>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs font-medium text-[#57534E]">Total</span>
        <span className="font-mono text-base font-bold text-[#1C1917] tabular-nums">
          ₹{cart.total_inr}
        </span>
      </div>

      <button
        type="button"
        disabled={confirmingEmpty}
        onClick={onPreviewOrder}
        className="mt-3 w-full rounded-lg bg-[#E85D04] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D04F00]"
      >
        Preview Order
      </button>
    </section>
  );
}
