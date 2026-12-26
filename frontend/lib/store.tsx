"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  addToCart,
  cancelOrder,
  createGroupOrder,
  getCart,
  getProfile,
  listOrders,
  subscribeOrderStream,
  type AuthResponse,
  type Cart,
  type CreateGroupResponse,
  type Order,
  type UserProfile,
} from "@/lib/api";

const TOKEN_STORAGE_KEY = "twiggy_genie_jwt";

interface AppContextValue {
  booting: boolean;
  token: string | null;
  profile: UserProfile | null;
  cart: Cart | null;
  busyDishId: string | null;
  recentOrders: Order[];
  activeOrderId: string | null;
  activeOrder: Order | null;
  cancellingId: string | null;
  basketOpen: boolean;
  setBasketOpen: (open: boolean) => void;
  toggleBasket: () => void;
  ttsEnabled: boolean;
  toggleTTS: () => void;
  profileOpen: boolean;
  setProfileOpen: (open: boolean) => void;
  mcpOpen: boolean;
  setMcpOpen: (open: boolean) => void;
  groupShare: CreateGroupResponse | null;
  setGroupShare: (res: CreateGroupResponse | null) => void;
  orderSuccess: Order | null;
  showOrderSuccess: (order: Order) => void;
  dismissOrderSuccess: () => void;
  chatResetKey: number;
  triggerNewChat: () => void;
  setSelectedOrderId: (id: string | null) => void;
  onAuthenticated: (auth: AuthResponse) => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onLogout: () => void;
  refreshCart: () => Promise<Cart | null>;
  refreshOrders: () => Promise<Order[]>;
  addDishToCart: (
    dishId: string,
    opts?: { quantity?: number; mode?: "add" | "set"; clearExisting?: boolean }
  ) => Promise<Cart>;
  updateCartItemQty: (dishId: string, nextQty: number) => Promise<void>;
  cancelActiveOrder: (orderId: string) => Promise<void>;
  startGroupOrder: (
    restaurantId?: string,
    copyHostCart?: boolean
  ) => Promise<CreateGroupResponse>;
  reorderPastOrder: (order: Order) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [basketOpen, setBasketOpen] = useState(true);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [groupShare, setGroupShare] = useState<CreateGroupResponse | null>(null);
  const [orderSuccess, setOrderSuccess] = useState<Order | null>(null);
  const [chatResetKey, setChatResetKey] = useState(0);

  const prevCartCountRef = useRef(0);

  // Restore session on initial mount
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!saved) {
        if (active) setBooting(false);
        return;
      }
      try {
        const prof = await getProfile(saved);
        if (!active) return;
        setToken(saved);
        setProfile(prof);
      } catch {
        window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load cart + orders whenever user changes
  useEffect(() => {
    if (!token) return;
    let active = true;
    (async () => {
      try {
        const [c, o] = await Promise.all([getCart(token), listOrders(token)]);
        if (!active) return;
        setCart(c);
        prevCartCountRef.current = c.items.reduce((s, i) => s + i.quantity, 0);
        const orders = o.orders || [];
        setRecentOrders(orders);
        const live = orders.find(
          (ord) => ord.status !== "DELIVERED" && ord.status !== "CANCELLED"
        );
        if (live) setSelectedOrderId(live.id);
      } catch {
        // ignore transient errors
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const activeOrderId = selectedOrderId;

  // Live SSE subscription for active order
  useEffect(() => {
    if (!token || !activeOrderId) return;
    const unsub = subscribeOrderStream(token, activeOrderId, {
      onStatus: (updated) => {
        setRecentOrders((prev) => {
          const idx = prev.findIndex((o) => o.id === updated.id);
          if (idx === -1) return [updated, ...prev];
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        });
      },
    });
    return unsub;
  }, [token, activeOrderId]);

  const refreshCart = useCallback(async () => {
    if (!token) return null;
    try {
      const next = await getCart(token);
      setCart(next);
      prevCartCountRef.current = next.items.reduce((s, i) => s + i.quantity, 0);
      return next;
    } catch {
      return null;
    }
  }, [token]);

  const refreshOrders = useCallback(async () => {
    if (!token) return [];
    try {
      const res = await listOrders(token);
      const orders = res.orders || [];
      setRecentOrders(orders);
      const live = orders.find(
        (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
      );
      if (live) {
        setSelectedOrderId((prev) => prev ?? live.id);
      }
      return orders;
    } catch {
      return [];
    }
  }, [token]);

  const addDishToCart = useCallback(
    async (
      dishId: string,
      opts?: { quantity?: number; mode?: "add" | "set"; clearExisting?: boolean }
    ) => {
      if (!token) throw new Error("Not signed in");
      setBusyDishId(dishId);
      try {
        const updated = await addToCart(token, {
          dish_id: dishId,
          quantity: opts?.quantity ?? 1,
          mode: opts?.mode ?? "add",
          clear_existing: opts?.clearExisting,
        });
        const prevCount = prevCartCountRef.current;
        const nextCount = updated.items.reduce((s, i) => s + i.quantity, 0);
        prevCartCountRef.current = nextCount;
        setCart(updated);
        // Smoothly auto-open basket when adding the first item to an empty basket
        if (prevCount === 0 && nextCount > 0) {
          setBasketOpen(true);
        }
        return updated;
      } finally {
        setBusyDishId(null);
      }
    },
    [token]
  );

  const updateCartItemQty = useCallback(
    async (dishId: string, nextQty: number) => {
      if (!token) return;
      setBusyDishId(dishId);
      try {
        const updated = await addToCart(token, {
          dish_id: dishId,
          quantity: Math.max(0, nextQty),
          mode: "set",
        });
        prevCartCountRef.current = updated.items.reduce(
          (s, i) => s + i.quantity,
          0
        );
        setCart(updated);
      } catch {
        void refreshCart();
      } finally {
        setBusyDishId(null);
      }
    },
    [token, refreshCart]
  );

  const cancelActiveOrder = useCallback(
    async (orderId: string) => {
      if (!token) return;
      setCancellingId(orderId);
      try {
        const updated = await cancelOrder(token, orderId);
        setRecentOrders((prev) =>
          prev.map((o) => (o.id === updated.id ? updated : o))
        );
      } finally {
        setCancellingId(null);
      }
    },
    [token]
  );

  const startGroupOrder = useCallback(
    async (restaurantId?: string, copyHostCart = false) => {
      if (!token) throw new Error("Sign in to start a group order");
      const res = await createGroupOrder(token, {
        restaurant_id: restaurantId,
        copy_host_cart: copyHostCart,
      });
      setGroupShare(res);
      return res;
    },
    [token]
  );

  const reorderPastOrder = useCallback(
    async (order: Order) => {
      if (!token || !order.items.length) return;
      for (let i = 0; i < order.items.length; i++) {
        const it = order.items[i];
        await addDishToCart(it.dish_id, {
          quantity: it.quantity,
          mode: "set",
          clearExisting: i === 0,
        });
      }
      setBasketOpen(true);
    },
    [token, addDishToCart]
  );

  const onAuthenticated = useCallback((auth: AuthResponse) => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
    setToken(auth.token);
    setProfile(auth.profile);
    setCart(null);
    setRecentOrders([]);
    setSelectedOrderId(null);
    prevCartCountRef.current = 0;
    setChatResetKey((k) => k + 1);
  }, []);

  const onLogout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setProfile(null);
    setCart(null);
    setRecentOrders([]);
    setSelectedOrderId(null);
    prevCartCountRef.current = 0;
    setProfileOpen(false);
    setMcpOpen(false);
    setGroupShare(null);
  }, []);

  const toggleTTS = useCallback(() => {
    setTtsEnabled((v) => {
      if (v && typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
      return !v;
    });
  }, []);

  const toggleBasket = useCallback(() => {
    setBasketOpen((v) => !v);
  }, []);

  const triggerNewChat = useCallback(() => {
    setChatResetKey((k) => k + 1);
  }, []);

  const showOrderSuccess = useCallback((order: Order) => {
    setOrderSuccess(order);
  }, []);

  const dismissOrderSuccess = useCallback(() => {
    setOrderSuccess(null);
  }, []);

  const activeOrder = useMemo(
    () => recentOrders.find((o) => o.id === activeOrderId) || null,
    [recentOrders, activeOrderId]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      booting,
      token,
      profile,
      cart,
      busyDishId,
      recentOrders,
      activeOrderId,
      activeOrder,
      cancellingId,
      basketOpen,
      setBasketOpen,
      toggleBasket,
      ttsEnabled,
      toggleTTS,
      profileOpen,
      setProfileOpen,
      mcpOpen,
      setMcpOpen,
      groupShare,
      setGroupShare,
      orderSuccess,
      showOrderSuccess,
      dismissOrderSuccess,
      chatResetKey,
      triggerNewChat,
      setSelectedOrderId,
      onAuthenticated,
      onProfileUpdated: setProfile,
      onLogout,
      refreshCart,
      refreshOrders,
      addDishToCart,
      updateCartItemQty,
      cancelActiveOrder,
      startGroupOrder,
      reorderPastOrder,
    }),
    [
      booting,
      token,
      profile,
      cart,
      busyDishId,
      recentOrders,
      activeOrderId,
      activeOrder,
      cancellingId,
      basketOpen,
      toggleBasket,
      ttsEnabled,
      toggleTTS,
      profileOpen,
      mcpOpen,
      groupShare,
      orderSuccess,
      showOrderSuccess,
      dismissOrderSuccess,
      chatResetKey,
      triggerNewChat,
      onAuthenticated,
      onLogout,
      refreshCart,
      refreshOrders,
      addDishToCart,
      updateCartItemQty,
      cancelActiveOrder,
      startGroupOrder,
      reorderPastOrder,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
