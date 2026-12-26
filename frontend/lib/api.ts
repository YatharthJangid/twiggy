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

export interface RestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description_sanitized: string;
  injection_flagged: boolean;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
  travel_minutes: number;
  min_eta_minutes: number;
  safe_dish_count: number;
  matching_dish_count: number;
}

export interface MenuDish {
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

export interface MenuResponse {
  restaurant: RestaurantSummary;
  dishes: MenuDish[];
}

export interface GroupItem {
  id: string;
  dish_id: string;
  dish_name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  unit_price: number;
  quantity: number;
  line_total_inr: number;
  prep_minutes: number;
}

export interface GroupParticipant {
  name: string;
  items: GroupItem[];
  subtotal_inr: number;
  item_count: number;
}

export interface GroupMenuDish extends MenuDish {
  safe_for_host?: boolean;
  blocked_allergen?: string;
}

export interface GroupOrder {
  code: string;
  host_user_id: string;
  host_name: string;
  host_diet?: DietType;
  city: string;
  status: "OPEN" | "LOCKED" | "ORDERED" | "CLOSED";
  order_id?: string;
  restaurant: RestaurantSummary;
  menu: GroupMenuDish[];
  participants: GroupParticipant[];
  total_inr: number;
  total_items: number;
  eta_minutes: number;
  created_at: string;
}

export interface CreateGroupResponse {
  code: string;
  share_path: string;
  group: GroupOrder;
}

export function searchRestaurants(
  token: string,
  params: {
    city?: string;
    cuisine?: string;
    query?: string;
    max_price?: number;
    min_rating?: number;
    max_eta_minutes?: number;
    open_only?: boolean;
    limit?: number;
  } = {},
  baseUrl?: string
): Promise<{ restaurants: RestaurantSummary[] }> {
  const qs = new URLSearchParams();
  if (params.city) qs.set("city", params.city);
  if (params.cuisine) qs.set("cuisine", params.cuisine);
  if (params.query) qs.set("query", params.query);
  if (params.max_price && params.max_price > 0) qs.set("max_price", String(params.max_price));
  if (params.min_rating && params.min_rating > 0) qs.set("min_rating", String(params.min_rating));
  if (params.max_eta_minutes && params.max_eta_minutes > 0) qs.set("max_eta_minutes", String(params.max_eta_minutes));
  if (params.open_only !== undefined) qs.set("open_only", String(params.open_only));
  if (params.limit && params.limit > 0) qs.set("limit", String(params.limit));
  const query = qs.toString();
  return request<{ restaurants: RestaurantSummary[] }>(
    `/api/restaurants${query ? `?${query}` : ""}`,
    { token, baseUrl }
  );
}

export function getRestaurantMenu(
  token: string,
  restaurantId: string,
  safeOnly = false,
  baseUrl?: string
): Promise<MenuResponse> {
  const qs = safeOnly ? "?safe_only=true" : "";
  return request<MenuResponse>(
    `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs}`,
    { token, baseUrl }
  );
}

export function createGroupOrder(
  token: string,
  payload: { restaurant_id?: string; copy_host_cart?: boolean },
  baseUrl?: string
): Promise<CreateGroupResponse> {
  return request<CreateGroupResponse>("/api/groups", {
    method: "POST",
    token,
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function getGroupOrder(
  code: string,
  baseUrl?: string
): Promise<GroupOrder> {
  return request<GroupOrder>(`/api/groups/${encodeURIComponent(code)}`, {
    baseUrl,
  });
}

export function addGroupOrderItem(
  code: string,
  payload: {
    participant_name: string;
    dish_id: string;
    quantity?: number;
    mode?: "add" | "set";
  },
  baseUrl?: string
): Promise<GroupOrder> {
  return request<GroupOrder>(`/api/groups/${encodeURIComponent(code)}/items`, {
    method: "POST",
    body: JSON.stringify(payload),
    baseUrl,
  });
}

export function checkoutGroupOrder(
  token: string,
  code: string,
  baseUrl?: string
): Promise<PreviewOrderResponse> {
  return request<PreviewOrderResponse>(
    `/api/groups/${encodeURIComponent(code)}/checkout`,
    { method: "POST", token, baseUrl }
  );
}

export function placeGroupOrder(
  token: string,
  code: string,
  payload: { confirmation_id: string; confirm_high_value?: boolean },
  baseUrl?: string
): Promise<{ order: Order; group: GroupOrder }> {
  return request<{ order: Order; group: GroupOrder }>(
    `/api/groups/${encodeURIComponent(code)}/place`,
    {
      method: "POST",
      token,
      body: JSON.stringify(payload),
      baseUrl,
    }
  );
}

export function subscribeGroupStream(
  code: string,
  handlers: {
    onUpdate: (group: GroupOrder) => void;
    onError?: (err: unknown) => void;
  },
  baseUrl: string = DEFAULT_BACKEND_URL
): () => void {
  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(
        `${baseUrl}/api/groups/${encodeURIComponent(code)}/stream`,
        {
          method: "GET",
          headers: { Accept: "text/event-stream" },
          signal: controller.signal,
        }
      );
      if (!res.ok || !res.body) return;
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
            if (line.startsWith("event:")) eventType = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
          }
          if (eventType === "group" && dataLines.length > 0) {
            handlers.onUpdate(JSON.parse(dataLines.join("\n")) as GroupOrder);
          }
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) handlers.onError?.(err);
    }
  })();

  return () => controller.abort();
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
