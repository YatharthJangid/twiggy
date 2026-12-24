import type { UIMessage } from "ai";

export interface NormalizedToolPart {
  toolCallId: string;
  toolName: string;
  state: string;
  input: unknown;
  output: unknown;
  isError: boolean;
  errorCode?: string;
  errorMessage?: string;
  summary: string;
}

export interface CatalogRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description_sanitized?: string;
  injection_flagged?: boolean;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  travel_minutes: number;
  min_eta_minutes: number;
  matching_dish_count?: number;
}

export interface CatalogDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number;
  safe_for_user: boolean;
  blocked_reason?: string;
  blocked_detail?: string;
}

export interface PreviewReceiptData {
  confirmation_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: Array<{
    dish_id: string;
    name: string;
    veg_type?: "veg" | "egg" | "nonveg";
    unit_price: number;
    quantity: number;
    line_total_inr: number;
  }>;
  total_inr: number;
  eta_minutes: number;
  delivery_address: string;
  requires_high_value_confirmation: boolean;
  exceeds_budget: boolean;
  expires_at: string;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Unwraps MCP CallToolResult payloads (which may arrive as structuredContent,
 * raw objects, or { content: [{ type: 'text', text: '{...}' }] }).
 */
export function unwrapToolOutput(raw: unknown): {
  data: Record<string, unknown> | null;
  isError: boolean;
  errorCode?: string;
  errorMessage?: string;
} {
  if (!raw) return { data: null, isError: false };

  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return unwrapToolOutput(parsed);
    } catch {
      return { data: null, isError: false };
    }
  }

  if (!isRecord(raw)) return { data: null, isError: false };

  if (raw.structuredContent && isRecord(raw.structuredContent)) {
    const sc = raw.structuredContent;
    if (raw.isError === true || sc.error === true) {
      return {
        data: sc,
        isError: true,
        errorCode: typeof sc.code === "string" ? sc.code : undefined,
        errorMessage: typeof sc.message === "string" ? sc.message : undefined,
      };
    }
    return { data: sc, isError: false };
  }

  if (Array.isArray(raw.content) && raw.content.length > 0) {
    const first = raw.content[0];
    if (isRecord(first) && typeof first.text === "string") {
      try {
        const inner = JSON.parse(first.text) as unknown;
        if (isRecord(inner)) {
          const isErr = raw.isError === true || inner.error === true;
          return {
            data: inner,
            isError: isErr,
            errorCode: typeof inner.code === "string" ? inner.code : undefined,
            errorMessage:
              typeof inner.message === "string" ? inner.message : undefined,
          };
        }
      } catch {
        if (raw.isError === true) {
          return { data: null, isError: true, errorMessage: first.text };
        }
      }
    }
  }

  if (raw.error === true && typeof raw.code === "string") {
    return {
      data: raw,
      isError: true,
      errorCode: raw.code,
      errorMessage: typeof raw.message === "string" ? raw.message : undefined,
    };
  }

  return { data: raw, isError: raw.isError === true };
}

function summarizeTool(
  toolName: string,
  state: string,
  data: Record<string, unknown> | null,
  isError: boolean,
  errorCode?: string
): string {
  if (state === "input-streaming" || state === "input-available") {
    return "Running…";
  }
  if (isError) {
    return errorCode ? `Blocked: ${errorCode}` : "Blocked";
  }
  if (!data) return "Done";

  switch (toolName) {
    case "search_restaurants": {
      const count =
        typeof data.count === "number"
          ? data.count
          : Array.isArray(data.restaurants)
            ? data.restaurants.length
            : 0;
      return `${count} ${count === 1 ? "match" : "matches"}`;
    }
    case "get_menu": {
      const rest = isRecord(data.restaurant) ? data.restaurant : null;
      const dishes = Array.isArray(data.dishes) ? data.dishes.length : 0;
      const name = typeof rest?.id === "string" ? rest.id : "Menu";
      return `${name} · ${dishes} dishes`;
    }
    case "add_to_cart": {
      const total = typeof data.total_inr === "number" ? `₹${data.total_inr}` : "updated";
      const items = Array.isArray(data.items) ? data.items.length : 0;
      return `${items} ${items === 1 ? "item" : "items"} · ${total}`;
    }
    case "view_cart": {
      const items = Array.isArray(data.items) ? data.items.length : 0;
      return items === 0
        ? "Empty"
        : `${items} ${items === 1 ? "item" : "items"} · ₹${data.total_inr ?? 0}`;
    }
    case "preview_order": {
      return `Receipt · ₹${data.total_inr ?? 0}`;
    }
    case "place_order": {
      const status = typeof data.status === "string" ? data.status : "PLACED";
      return `${status} · ₹${data.total_inr ?? 0}`;
    }
    case "track_order": {
      return typeof data.status === "string" ? data.status : "Tracked";
    }
    case "cancel_order": {
      return "CANCELLED";
    }
    default:
      return "Done";
  }
}

export function normalizeToolPart(
  part: UIMessage["parts"][number]
): NormalizedToolPart | null {
  const p = part as Record<string, unknown>;
  const type = typeof p.type === "string" ? p.type : "";

  let toolName = "";
  if (type === "dynamic-tool" && typeof p.toolName === "string") {
    toolName = p.toolName;
  } else if (type.startsWith("tool-")) {
    toolName = type.slice(5);
  } else {
    return null;
  }

  const toolCallId =
    typeof p.toolCallId === "string" ? p.toolCallId : `${toolName}-${Math.random()}`;
  const state = typeof p.state === "string" ? p.state : "output-available";
  const input = p.input;

  if (state === "output-error" || state === "output-denied") {
    const errText =
      typeof p.errorText === "string" ? p.errorText : "Tool call blocked";
    let code: string | undefined;
    let msg = errText;
    try {
      const parsed = JSON.parse(errText) as Record<string, unknown>;
      if (typeof parsed.code === "string") code = parsed.code;
      if (typeof parsed.message === "string") msg = parsed.message;
    } catch {
      // plain string error text
    }
    return {
      toolCallId,
      toolName,
      state,
      input,
      output: { code, message: msg },
      isError: true,
      errorCode: code,
      errorMessage: msg,
      summary: summarizeTool(toolName, state, null, true, code),
    };
  }

  const unwrapped = unwrapToolOutput(p.output);
  return {
    toolCallId,
    toolName,
    state,
    input,
    output: unwrapped.data ?? p.output,
    isError: unwrapped.isError,
    errorCode: unwrapped.errorCode,
    errorMessage: unwrapped.errorMessage,
    summary: summarizeTool(
      toolName,
      state,
      unwrapped.data,
      unwrapped.isError,
      unwrapped.errorCode
    ),
  };
}

export function extractRestaurants(output: unknown): CatalogRestaurant[] {
  if (!isRecord(output) || !Array.isArray(output.restaurants)) return [];
  return output.restaurants as CatalogRestaurant[];
}

export function extractMenuDishes(output: unknown): {
  restaurantName: string;
  restaurantId: string;
  isOpen: boolean;
  dishes: CatalogDish[];
} | null {
  if (!isRecord(output) || !Array.isArray(output.dishes)) return null;
  const rest = isRecord(output.restaurant) ? output.restaurant : null;
  return {
    restaurantId: typeof rest?.id === "string" ? rest.id : "",
    restaurantName: typeof rest?.name === "string" ? rest.name : "",
    isOpen: rest?.is_open !== false,
    dishes: output.dishes as CatalogDish[],
  };
}

export function extractReceipt(output: unknown): PreviewReceiptData | null {
  if (!isRecord(output)) return null;
  if (
    typeof output.confirmation_id !== "string" ||
    !Array.isArray(output.items)
  ) {
    return null;
  }
  return output as unknown as PreviewReceiptData;
}

export function extractPlacedOrderId(output: unknown): string | null {
  if (!isRecord(output)) return null;
  if (typeof output.id === "string" && output.id.startsWith("ORD_")) {
    return output.id;
  }
  return null;
}
