"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Search,
  UtensilsCrossed,
  ShoppingBag,
  Receipt,
  ShieldAlert,
  Loader2,
  ChevronDown,
  ChevronRight,
  Clock,
  Ban,
} from "lucide-react";
import type { NormalizedToolPart } from "@/lib/tool-parts";

interface ToolTraceAccordionProps {
  tools: NormalizedToolPart[];
  defaultCity?: string;
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

function stepIcon(tool: NormalizedToolPart) {
  if (tool.state === "input-streaming" || tool.state === "input-available") {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#111111]" />;
  }
  if (tool.isError) {
    return <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-[#B45309]" />;
  }
  switch (tool.toolName) {
    case "search_restaurants":
      return <Search className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "get_menu":
      return <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "add_to_cart":
    case "view_cart":
      return <ShoppingBag className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "preview_order":
      return <Receipt className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "place_order":
      return <Check className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "track_order":
      return <Clock className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    case "cancel_order":
      return <Ban className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
    default:
      return <Check className="h-3.5 w-3.5 shrink-0 text-[#111111]" />;
  }
}

function humanizeStep(tool: NormalizedToolPart, defaultCity?: string): string {
  const input = asRecord(tool.input);
  const output = asRecord(tool.output);

  if (tool.isError) {
    switch (tool.errorCode) {
      case "ALLERGEN_VIOLATION":
        return "Blocked allergen conflict";
      case "DIET_VIOLATION":
        return "Blocked dietary conflict";
      case "RESTAURANT_CLOSED":
        return "Blocked closed restaurant";
      case "HIGH_VALUE_CONFIRMATION_REQUIRED":
        return "Paused for confirmation above ₹2,000";
      case "DIFFERENT_RESTAURANT":
        return "Basket has items from another restaurant";
      case "CANCELLATION_WINDOW_CLOSED":
        return "Cancellation window closed";
      default:
        return "Paused by safety check";
    }
  }

  switch (tool.toolName) {
    case "search_restaurants": {
      const city =
        typeof input.city === "string" && input.city
          ? input.city
          : defaultCity || "nearby";
      const details: string[] = [];
      if (typeof input.cuisine === "string" && input.cuisine) {
        details.push(input.cuisine);
      } else if (typeof input.query === "string" && input.query) {
        details.push(`"${input.query}"`);
      }
      if (typeof input.min_spice === "number" && input.min_spice >= 1) {
        details.push("Spicy");
      }
      if (typeof input.max_price === "number" && input.max_price > 0) {
        details.push(`under ₹${input.max_price}`);
      }
      if (typeof input.max_eta_minutes === "number" && input.max_eta_minutes > 0) {
        details.push(`≤ ${input.max_eta_minutes} min`);
      }
      return details.length > 0
        ? `Searched ${city} · ${details.join(" ")}`
        : `Searched ${city}`;
    }
    case "get_menu": {
      const rest = asRecord(output.restaurant);
      const name = typeof rest.name === "string" ? rest.name : "menu";
      return `Checked ${name}`;
    }
    case "add_to_cart": {
      const name =
        typeof output.restaurant_name === "string"
          ? ` (${output.restaurant_name})`
          : "";
      return `Updated basket${name}`;
    }
    case "view_cart":
      return "Checked basket";
    case "preview_order":
      return "Prepared receipt";
    case "place_order":
      return "Placed order";
    case "track_order":
      return "Checked live status";
    case "cancel_order":
      return "Cancelled order";
    default:
      return tool.toolName.replace(/_/g, " ");
  }
}

/**
 * Pure human-readable summary card (ZERO raw JSON shown to consumers).
 */
function humanStepDetail(
  tool: NormalizedToolPart,
  defaultCity?: string
): { headline: string; meta: Array<{ label: string; value: string }> } {
  const input = asRecord(tool.input);
  const output = asRecord(tool.output);

  if (tool.isError) {
    return {
      headline: tool.errorMessage || "Blocked by a dietary or safety rule.",
      meta: [],
    };
  }

  switch (tool.toolName) {
    case "search_restaurants": {
      const city =
        typeof input.city === "string" && input.city
          ? input.city
          : defaultCity || "your city";
      const count =
        typeof output.count === "number"
          ? output.count
          : Array.isArray(output.restaurants)
            ? output.restaurants.length
            : 0;
      const meta: Array<{ label: string; value: string }> = [
        { label: "Location", value: city },
        { label: "Matches", value: `${count} open` },
      ];
      if (typeof input.max_price === "number" && input.max_price > 0) {
        meta.push({ label: "Budget", value: `Up to ₹${input.max_price}` });
      }
      if (typeof input.cuisine === "string" && input.cuisine) {
        meta.push({ label: "Cuisine", value: input.cuisine });
      }
      return {
        headline: `${count} open ${count === 1 ? "restaurant" : "restaurants"} in ${city}`,
        meta,
      };
    }
    case "get_menu": {
      const rest = asRecord(output.restaurant);
      const dishes = Array.isArray(output.dishes) ? output.dishes : [];
      const safeCount = dishes.filter((d) => asRecord(d).safe_for_user !== false).length;
      const name = typeof rest.name === "string" ? rest.name : "Restaurant";
      return {
        headline: `${safeCount} safe ${safeCount === 1 ? "dish" : "dishes"} from ${name}`,
        meta: [
          ...(typeof rest.cuisine === "string"
            ? [{ label: "Cuisine", value: rest.cuisine }]
            : []),
          ...(typeof rest.min_eta_minutes === "number"
            ? [{ label: "ETA", value: `~${rest.min_eta_minutes} min` }]
            : []),
        ],
      };
    }
    case "add_to_cart": {
      const items = Array.isArray(output.items) ? output.items : [];
      const total = typeof output.total_inr === "number" ? output.total_inr : 0;
      const targetDishId = typeof input.dish_id === "string" ? input.dish_id : "";
      const matched = items.find((it) => asRecord(it).dish_id === targetDishId);
      const mRec = matched ? asRecord(matched) : null;
      const headline = mRec
        ? `Added ${String(mRec.name || "item")} (×${String(mRec.quantity || 1)}) · ₹${String(mRec.line_total_inr || 0)}`
        : `Basket updated · ₹${total}`;
      return {
        headline,
        meta: [
          ...(typeof output.restaurant_name === "string"
            ? [{ label: "Restaurant", value: output.restaurant_name }]
            : []),
          { label: "Basket total", value: `₹${total}` },
        ],
      };
    }
    case "view_cart": {
      const items = Array.isArray(output.items) ? output.items : [];
      const total = typeof output.total_inr === "number" ? output.total_inr : 0;
      if (items.length === 0) {
        return { headline: "Your basket is currently empty.", meta: [] };
      }
      return {
        headline: `${items.length} ${items.length === 1 ? "item" : "items"} · ₹${total}`,
        meta: [
          ...(typeof output.restaurant_name === "string"
            ? [{ label: "Restaurant", value: output.restaurant_name }]
            : []),
          ...(typeof output.eta_minutes === "number" && output.eta_minutes > 0
            ? [{ label: "ETA", value: `~${output.eta_minutes} min` }]
            : []),
        ],
      };
    }
    case "preview_order": {
      const items = Array.isArray(output.items) ? output.items : [];
      const total = typeof output.total_inr === "number" ? output.total_inr : 0;
      const eta = typeof output.eta_minutes === "number" ? output.eta_minutes : 0;
      const addr =
        typeof output.delivery_address === "string"
          ? output.delivery_address
          : "Saved address";
      return {
        headline: `${items.length} ${items.length === 1 ? "item" : "items"} · ₹${total} · ~${eta} min · ${addr}`,
        meta: [
          ...(typeof output.restaurant_name === "string"
            ? [{ label: "Restaurant", value: output.restaurant_name }]
            : []),
          {
            label: "Confirmation",
            value:
              output.requires_high_value_confirmation === true
                ? "Requires >₹2,000 approval"
                : "Ready for approval",
          },
        ],
      };
    }
    case "place_order": {
      const rest =
        typeof output.restaurant_name === "string"
          ? output.restaurant_name
          : "Restaurant";
      const total = typeof output.total_inr === "number" ? output.total_inr : 0;
      const eta = typeof output.eta_minutes === "number" ? output.eta_minutes : 0;
      return {
        headline: `Confirmed · ${rest} · ₹${total}`,
        meta: [
          ...(typeof output.delivery_address === "string"
            ? [{ label: "Address", value: output.delivery_address }]
            : []),
          ...(eta > 0 ? [{ label: "ETA", value: `~${eta} min` }] : []),
        ],
      };
    }
    case "track_order": {
      const status = typeof output.status === "string" ? output.status : "LIVE";
      return {
        headline: `Status: ${status.replace(/_/g, " ").toLowerCase()}`,
        meta: [
          ...(typeof output.eta_minutes === "number"
            ? [{ label: "ETA", value: `~${output.eta_minutes} min` }]
            : []),
        ],
      };
    }
    case "cancel_order":
      return { headline: "Order cancelled.", meta: [] };
    default:
      return { headline: "Completed.", meta: [] };
  }
}

function blockedPillLabel(tool: NormalizedToolPart): string {
  switch (tool.errorCode) {
    case "ALLERGEN_VIOLATION": {
      const m = tool.errorMessage?.match(
        /\b(dairy|gluten|soy|peanut|tree_nut|egg|shellfish)\b/i
      );
      return m ? `Blocked ${m[1].replace("_", " ")}` : "Blocked allergen";
    }
    case "DIET_VIOLATION":
      return "Blocked diet mismatch";
    case "RESTAURANT_CLOSED":
      return "Restaurant closed";
    case "HIGH_VALUE_CONFIRMATION_REQUIRED":
      return "Needs confirmation";
    case "DIFFERENT_RESTAURANT":
      return "Different restaurant";
    default:
      return "Safety check";
  }
}

export function ToolTraceAccordion({
  tools,
  defaultCity,
}: ToolTraceAccordionProps) {
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (tools.length === 0) return null;

  const anyRunning = tools.some(
    (t) => t.state === "input-streaming" || t.state === "input-available"
  );
  const blockedTools = tools.filter((t) => t.isError);

  const uniqueLabels: string[] = [];
  for (const t of tools) {
    const lbl = humanizeStep(t, defaultCity);
    if (!uniqueLabels.includes(lbl)) uniqueLabels.push(lbl);
  }
  const summaryPhrase = uniqueLabels.slice(0, 3).join(" · ");
  const stepLabel = `${tools.length} ${tools.length === 1 ? "step" : "steps"}`;

  return (
    <div className="mb-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#F6F6F6] px-3 py-1.5 text-[12.5px] font-medium text-[#545454] transition-colors hover:bg-[#EEEEEE] hover:text-[#000000] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/15"
        >
          {anyRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#111111]" />
          ) : (
            <Check className="h-3.5 w-3.5 shrink-0 text-[#111111]" />
          )}
          <span className="font-semibold text-[#000000] tabular-nums">
            {stepLabel}
          </span>
          <span className="text-[#9CA3AF]">·</span>
          <span className="truncate">{summaryPhrase}</span>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="inline-flex shrink-0"
          >
            <ChevronDown className="h-3.5 w-3.5 text-[#545454]" />
          </motion.span>
        </button>

        {blockedTools.slice(0, 2).map((bt) => (
          <span
            key={bt.toolCallId}
            className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11.5px] font-semibold text-[#B45309]"
          >
            <ShieldAlert className="h-3 w-3 shrink-0" />
            {blockedPillLabel(bt)}
          </span>
        ))}
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-2">
              {tools.map((tool) => {
                const isExpanded = expandedId === tool.toolCallId;
                const detail = humanStepDetail(tool, defaultCity);

                return (
                  <div key={tool.toolCallId}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedId(isExpanded ? null : tool.toolCallId)
                      }
                      className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-[#F6F6F6] focus-visible:outline-none"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        {stepIcon(tool)}
                        <span className="truncate font-medium text-[#000000]">
                          {humanizeStep(tool, defaultCity)}
                        </span>
                      </span>
                      <ChevronRight
                        className={`h-3.5 w-3.5 shrink-0 text-[#86868B] transition-transform ${
                          isExpanded ? "rotate-90" : ""
                        }`}
                      />
                    </button>

                    <AnimatePresence initial={false}>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="overflow-hidden"
                        >
                          <div className="mx-2 mb-2 mt-1 rounded-xl bg-[#F5F5F7] px-3.5 py-3 text-[13px]">
                            <div
                              className={`font-medium tabular-nums ${
                                tool.isError ? "text-[#B45309]" : "text-[#000000]"
                              }`}
                            >
                              {detail.headline}
                            </div>
                            {detail.meta.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-[#545454] tabular-nums">
                                {detail.meta.map((m) => (
                                  <span key={m.label}>
                                    <span className="text-[#86868B]">{m.label}: </span>
                                    <span className="font-medium text-[#000000]">
                                      {m.value}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
