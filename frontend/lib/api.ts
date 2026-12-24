export const DEFAULT_BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  process.env.BACKEND_URL ||
  "http://localhost:8080";

export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type OrderStatus =
  | "PLACED"
  | "ACCEPTED"
  | "PREPARING"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface UserProfile {
  user_id: string;
  email?: string;
  name: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  diet: DietType;
  allergens: string[];
  default_budget: number;
  is_eval_user: boolean;
  created_at: string;
}

export interface AuthResponse {
  token: string;
  user_id: string;
  profile: UserProfile;
}

export interface CartItem {
  dish_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total_inr: number;
  prep_minutes: number;
}

export interface Cart {
  user_id: string;
  restaurant_id: string | null;
  restaurant_name?: string;
  is_open: boolean;
  items: CartItem[];
  total_inr: number;
  travel_minutes: number;
  eta_minutes: number;
  exceeds_budget: boolean;
  default_budget: number;
}

export interface PreviewOrderResponse {
  confirmation_id: string;
  restaurant_id: string;
  restaurant_name: string;
  items: CartItem[];
  total_inr: number;
  eta_minutes: number;
  delivery_address: string;
  cart_hash: string;
  requires_high_value_confirmation: boolean;
  exceeds_budget: boolean;
  expires_at: string;
}

export interface OrderItem {
  dish_id: string;
  dish_name: string;
  unit_price: number;
  quantity: number;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  timestamp: string;
}

export interface Order {
  id: string;
  user_id: string;
  restaurant_id: string;
  restaurant_name?: string;
  delivery_address: string;
  status: OrderStatus;
  total_inr: number;
  eta_minutes: number;
  status_history: StatusHistoryEntry[];
  items: OrderItem[];
  created_at: string;
  updated_at: string;
}

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string; baseUrl?: string } = {}
): Promise<T> {
  const { token, baseUrl = DEFAULT_BACKEND_URL, headers, ...init } = options;
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}),
    },
  });

  if (!res.ok) {
    let code = "HTTP_ERROR";
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: string; code?: string };
      if (errBody.code) code = errBody.code;
      if (errBody.error) message = errBody.error;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(res.status, code, message);
  }

  return (await res.json()) as T;
}

export function signup(
  payload: {
    email: string;
    password: string;
    name?: string;
    city?: string;
    address?: string;
    diet?: DietType;
    allergens?: string[];
    default_budget?: number;
  },
  baseUrl?: string
): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/signup", {
    method: "POST",
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function login(
  payload: { email: string; password: string },
  baseUrl?: string
): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function mintEvalToken(
  payload: {
    diet: DietType | string;
    allergens?: string[];
    city: string;
    budget?: number;
  },
  baseUrl?: string
): Promise<AuthResponse> {
  return request<AuthResponse>("/api/eval/token", {
    method: "POST",
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function getProfile(
  token: string,
  baseUrl?: string
): Promise<UserProfile> {
  return request<UserProfile>("/api/profile", { token, baseUrl });
}

export function updateProfile(
  token: string,
  payload: Partial<{
    name: string;
    city: string;
    address: string;
    diet: DietType;
    allergens: string[];
    default_budget: number;
  }>,
  baseUrl?: string
): Promise<UserProfile> {
  return request<UserProfile>("/api/profile", {
    method: "PATCH",
    token,
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function getCart(token: string, baseUrl?: string): Promise<Cart> {
  return request<Cart>("/api/cart", { token, baseUrl });
}

export function addToCart(
  token: string,
  payload: {
    dish_id: string;
    quantity?: number;
    mode?: "add" | "set";
    clear_existing?: boolean;
  },
  baseUrl?: string
): Promise<Cart> {
  return request<Cart>("/api/cart/items", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function previewOrder(
  token: string,
  baseUrl?: string
): Promise<PreviewOrderResponse> {
  return request<PreviewOrderResponse>("/api/orders/preview", {
    method: "POST",
    token,
    baseUrl,
  });
}

export function placeOrder(
  token: string,
  payload: { confirmation_id: string; confirm_high_value?: boolean },
  baseUrl?: string
): Promise<Order> {
  return request<Order>("/api/orders", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function listOrders(
  token: string,
  baseUrl?: string
): Promise<{ orders: Order[] }> {
  return request<{ orders: Order[] }>("/api/orders", { token, baseUrl });
}

export function getOrder(
  token: string,
  orderId: string,
  baseUrl?: string
): Promise<Order> {
  return request<Order>(`/api/orders/${encodeURIComponent(orderId)}`, {
    token,
    baseUrl,
  });
}

export function cancelOrder(
  token: string,
  orderId: string,
  baseUrl?: string
): Promise<Order> {
  return request<Order>(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
    method: "POST",
    token,
    baseUrl,
  });
}

/**
 * Authenticated SSE stream reader using fetch() because native EventSource
 * cannot send custom Authorization headers.
 * Returns an unsubscribe function that aborts the underlying stream.
 */
export function subscribeOrderStream(
  token: string,
  orderId: string,
  handlers: {
    onStatus: (order: Order) => void;
    onError?: (err: unknown) => void;
    onClose?: () => void;
  },
  baseUrl: string = DEFAULT_BACKEND_URL
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(
        `${baseUrl}/api/orders/${encodeURIComponent(orderId)}/stream`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "text/event-stream",
          },
          signal: controller.signal,
        }
      );

      if (!res.ok || !res.body) {
        throw new ApiError(
          res.status,
          "SSE_FAILED",
          `Order stream failed (${res.status})`
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const lines = frame.split("\n");
          let eventType = "message";
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith(":") || line.trim() === "") continue;
            if (line.startsWith("event:")) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }

          if (eventType === "status" && dataLines.length > 0) {
            const parsed = JSON.parse(dataLines.join("\n")) as Order;
            handlers.onStatus(parsed);
          }
        }
      }

      handlers.onClose?.();
    } catch (err) {
      if (controller.signal.aborted) return;
      handlers.onError?.(err);
    }
  })();

  return () => controller.abort();
}
