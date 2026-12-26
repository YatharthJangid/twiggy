"use client";

import { AlertTriangle, MapPin, CheckCircle2 } from "lucide-react";
import type { PreviewReceiptData } from "@/lib/tool-parts";

interface ReceiptCardProps {
  receipt: PreviewReceiptData;
  consumed?: boolean;
  disabled?: boolean;
  onConfirm: (receipt: PreviewReceiptData) => void;
}

export function ReceiptCard({
  receipt,
  consumed,
  disabled,
  onConfirm,
}: ReceiptCardProps) {
  const highValue = receipt.requires_high_value_confirmation;

  return (
    <div className="my-3 overflow-hidden rounded-2xl border border-[#E5E5E5] bg-[#FFFFFF]">
      <div className="flex items-center justify-between border-b border-[#EEEEEE] px-5 py-4">
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-[#545454]">
            Order summary
          </div>
          <h3
            className="mt-0.5 truncate text-[17px] font-bold tracking-[-0.02em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {receipt.restaurant_name}
          </h3>
        </div>
        <span className="shrink-0 text-[13px] font-semibold text-[#000000] tabular-nums">
          ~{receipt.eta_minutes} min
        </span>
      </div>

      {(highValue || receipt.exceeds_budget) && (
        <div className="flex items-start gap-2 border-b border-[#F59E0B]/20 bg-[#FEF3C7] px-5 py-2.5 text-[12.5px] font-medium text-[#B45309]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">
            {highValue
              ? "Order exceeds ₹2,000 — explicit confirmation required."
              : "Order exceeds your default budget."}
          </span>
        </div>
      )}

      <div className="divide-y divide-[#F3F3F3] px-5">
        {receipt.items.map((item) => (
          <div
            key={item.dish_id}
            className="flex items-center justify-between py-3 text-[14px]"
          >
            <span className="truncate pr-3 text-[#000000]">
              <span className="mr-2 inline-flex h-5 min-w-[20px] items-center justify-center rounded-md bg-[#F3F3F3] px-1 text-[11.5px] font-semibold text-[#000000] tabular-nums">
                {item.quantity}
              </span>
              {item.name}
            </span>
            <span className="shrink-0 text-[14px] font-medium text-[#000000] tabular-nums">
              ₹{item.line_total_inr}
            </span>
          </div>
        ))}
      </div>

      <div className="border-t border-[#EEEEEE] bg-[#FFFFFF] px-5 pb-5 pt-4">
        {/* Uber Eats-style delivery address row with solid black filled map pin */}
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex min-w-0 items-center gap-2 text-[14px] font-medium text-[#000000]">
            <MapPin
              className="h-4 w-4 shrink-0 fill-[#000000] text-[#FFFFFF]"
              strokeWidth={1.75}
            />
            <span className="truncate">{receipt.delivery_address}</span>
          </span>
          <span className="shrink-0 text-[13px] font-medium text-[#545454] tabular-nums">
            {receipt.eta_minutes} min
          </span>
        </div>

        <div className="mt-3.5 flex items-center justify-between">
          <span className="text-[14px] font-semibold text-[#000000]">Total</span>
          <span className="text-[18px] font-bold text-[#000000] tabular-nums">
            ₹{receipt.total_inr}
          </span>
        </div>

        {consumed ? (
          <div className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-full bg-[#F3F3F3] py-3 text-[13.5px] font-medium text-[#000000]">
            <CheckCircle2 className="h-4 w-4 fill-[#000000] text-[#FFFFFF]" />
            Order placed
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onConfirm(receipt)}
            className="mt-4 w-full rounded-full bg-[#000000] py-3.5 text-[14px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F] disabled:opacity-50"
          >
            <span className="tabular-nums">
              {highValue
                ? `Confirm High-Value Order · ₹${receipt.total_inr}`
                : `Confirm & Place Order · ₹${receipt.total_inr}`}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
