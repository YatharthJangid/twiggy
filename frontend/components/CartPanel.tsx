"use client";

import { useState } from "react";
import {
  Minus,
  Plus,
  ShoppingBag,
  Clock,
  AlertTriangle,
  Users,
  PanelRightClose,
  Loader2,
} from "lucide-react";
import type { Cart } from "@/lib/api";
import { FssaiMark, JainPill } from "@/components/FssaiMark";

interface CartPanelProps {
  cart: Cart | null;
  busyDishId: string | null;
  receiptPending?: boolean;
  onUpdateQty: (dishId: string, nextQty: number) => void;
  onPreviewOrder: () => void;
  onStartGroupOrder?: () => Promise<void>;
  onCollapse?: () => void;
}

export function CartPanel({
  cart,
  busyDishId,
  receiptPending = false,
  onUpdateQty,
  onPreviewOrder,
  onStartGroupOrder,
  onCollapse,
}: CartPanelProps) {
  const [groupBusy, setGroupBusy] = useState(false);

  const handleGroup = async () => {
    if (!onStartGroupOrder) return;
    setGroupBusy(true);
    try {
      await onStartGroupOrder();
    } finally {
      setGroupBusy(false);
    }
  };

  if (!cart || cart.items.length === 0) {
    return (
      <section className="px-6 py-5">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[12px] font-semibold uppercase tracking-wider text-[#545454]">
            Basket
          </span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className="hidden h-8 w-8 items-center justify-center rounded-full text-[#545454] transition-colors hover:bg-[#F6F6F6] hover:text-[#000000] lg:flex"
              title="Collapse basket"
              aria-label="Collapse basket"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl bg-[#F6F6F6] px-6 py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFFFFF] text-[#000000]">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <h2
            className="mt-4 text-[16px] font-bold tracking-[-0.02em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Your basket is empty
          </h2>
          <p className="mt-1 max-w-[240px] text-[13px] leading-relaxed text-[#545454]">
            Ask Genie what you&apos;re craving or add a dish.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="px-6 py-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#545454]">
            Your basket
          </div>
          <h2
            className="mt-0.5 truncate text-[18px] font-bold tracking-[-0.02em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {cart.restaurant_name || cart.restaurant_id}
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F6F6] px-2.5 py-1 text-[11.5px] font-medium text-[#000000] tabular-nums">
            <Clock className="h-3 w-3 text-[#545454]" />
            {cart.eta_minutes} min
          </span>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              className="hidden h-8 w-8 items-center justify-center rounded-full text-[#545454] transition-colors hover:bg-[#F6F6F6] hover:text-[#000000] lg:flex"
              title="Collapse basket"
              aria-label="Collapse basket"
            >
              <PanelRightClose className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Line items — flat hairline dividers (no nested cards) */}
      <div className="mt-4 divide-y divide-[#EEEEEE] border-y border-[#EEEEEE]">
        {cart.items.map((item) => {
          const busy = busyDishId === item.dish_id;
          return (
            <div
              key={item.dish_id}
              className="flex items-center justify-between gap-3 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <FssaiMark vegType={item.veg_type} />
                  <span className="truncate text-[14px] font-semibold text-[#000000]">
                    {item.name}
                  </span>
                  {item.jain_friendly && <JainPill />}
                </div>
                <div className="mt-0.5 pl-5 text-[12.5px] text-[#545454] tabular-nums">
                  ₹{item.unit_price}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div className="inline-flex items-center rounded-full bg-[#F6F6F6]">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#000000] transition-colors hover:bg-[#EEEEEE] disabled:opacity-40"
                    aria-label={`Decrease quantity of ${item.name}`}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-5 text-center text-[12.5px] font-semibold text-[#000000] tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUpdateQty(item.dish_id, item.quantity + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#000000] transition-colors hover:bg-[#EEEEEE] disabled:opacity-40"
                    aria-label={`Increase quantity of ${item.name}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="w-14 text-right text-[14px] font-semibold text-[#000000] tabular-nums">
                  ₹{item.line_total_inr}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Budget / High-value alerts */}
      {(cart.total_inr > 2000 || cart.exceeds_budget) && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-3.5 py-2.5 text-[12px] font-medium text-[#B45309]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">
            {cart.total_inr > 2000
              ? "Exceeds ₹2,000 — requires double confirmation"
              : `Exceeds ₹${cart.default_budget} budget`}
          </span>
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        <span className="text-[14px] font-medium text-[#545454]">Subtotal</span>
        <span className="text-[17px] font-bold text-[#000000] tabular-nums">
          ₹{cart.total_inr}
        </span>
      </div>

      <button
        type="button"
        onClick={onPreviewOrder}
        className={`mt-4 w-full rounded-full py-3.5 text-[14px] font-semibold transition-colors ${
          receiptPending
            ? "bg-[#EEEEEE] text-[#000000] hover:bg-[#E2E2E2]"
            : "bg-[#000000] text-[#FFFFFF] hover:bg-[#1F1F1F]"
        }`}
      >
        <span className="tabular-nums">
          {receiptPending ? "Refresh receipt" : `Preview Order · ₹${cart.total_inr}`}
        </span>
      </button>

      {onStartGroupOrder && (
        <button
          type="button"
          disabled={groupBusy}
          onClick={() => void handleGroup()}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F6F6F6] py-2.5 text-[13px] font-semibold text-[#000000] transition-colors hover:bg-[#EEEEEE] disabled:opacity-50"
        >
          {groupBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Users className="h-3.5 w-3.5" />
          )}
          Start Group Order
        </button>
      )}
    </section>
  );
}
