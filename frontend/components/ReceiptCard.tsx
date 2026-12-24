"use client";

import { AlertTriangle, MapPin, Clock, ReceiptText } from "lucide-react";
import type { PreviewReceiptData } from "@/lib/tool-parts";

interface ReceiptCardProps {
  receipt: PreviewReceiptData;
  disabled?: boolean;
  onConfirm: (receipt: PreviewReceiptData) => void;
}

export function ReceiptCard({ receipt, disabled, onConfirm }: ReceiptCardProps) {
  const highValue = receipt.requires_high_value_confirmation;

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-[#E7E5E4] bg-[#FFFFFF]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-dashed border-[#D6D3D1] px-4 py-3">
        <div className="flex items-center gap-2 min-w-0">
          <ReceiptText className="h-4 w-4 shrink-0 text-[#E85D04]" />
          <span
            className="truncate text-sm font-bold text-[#1C1917]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {receipt.restaurant_name}
          </span>
        </div>
        <span className="font-mono text-[10px] font-medium text-[#57534E] tabular-nums shrink-0">
          {receipt.confirmation_id}
        </span>
      </div>

      {/* Warning banner if >₹2,000 or over budget */}
      {(highValue || receipt.exceeds_budget) && (
        <div className="flex items-start gap-2 border-b border-[#F59E0B]/25 bg-[#FFFBEB] px-4 py-2.5 text-xs font-medium text-[#B45309]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums">
            {highValue
              ? "Order exceeds ₹2,000 — explicit high-value confirmation required."
              : "Order exceeds your default budget."}
          </span>
        </div>
      )}

      {/* Line items */}
      <div className="divide-y divide-[#F3F0EA] px-4 py-1">
        {receipt.items.map((item) => (
          <div
            key={item.dish_id}
            className="flex items-center justify-between py-2 text-[13px]"
          >
            <span className="truncate pr-3 text-[#1C1917]">
              <span className="font-mono text-xs font-semibold text-[#57534E] tabular-nums">
                {item.quantity}×
              </span>{" "}
              {item.name}
            </span>
            <span className="font-mono text-[13px] font-medium text-[#1C1917] tabular-nums shrink-0">
              ₹{item.line_total_inr}
            </span>
          </div>
        ))}
      </div>

      {/* Meta & total */}
      <div className="border-t border-dashed border-[#D6D3D1] bg-[#FAF8F5] px-4 py-3">
        <div className="flex items-center justify-between text-xs text-[#57534E]">
          <span className="inline-flex items-center gap-1 truncate pr-2">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{receipt.delivery_address}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-mono tabular-nums shrink-0">
            <Clock className="h-3 w-3" />
            {receipt.eta_minutes}m
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-xs font-semibold text-[#57534E]">Total</span>
          <span className="font-mono text-base font-bold text-[#1C1917] tabular-nums">
            ₹{receipt.total_inr}
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onConfirm(receipt)}
          className="mt-3 w-full rounded-lg bg-[#E85D04] py-2.5 font-mono text-xs font-semibold text-white tabular-nums transition-colors hover:bg-[#D04F00] disabled:opacity-50"
        >
          {highValue
            ? `Confirm High-Value Order · ₹${receipt.total_inr}`
            : `Confirm & Place Order · ₹${receipt.total_inr}`}
        </button>
      </div>
    </div>
  );
}
