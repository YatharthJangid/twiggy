"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import {
  ShieldCheck,
  CloudSun,
  ShoppingBag,
  MessageSquare,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import {
  addToCart,
  cancelOrder,
  getCart,
  getProfile,
  listOrders,
  subscribeOrderStream,
  type AuthResponse,
  type Cart,
  type Order,
  type OrderStatus,
  type UserProfile,
} from "@/lib/api";
import { formatAllergenLabel, formatDietLabel } from "@/lib/constants";
import {
  extractMenuDishes,
  extractPlacedOrderId,
  extractReceipt,
  extractRestaurants,
  normalizeToolPart,
  type PreviewReceiptData,
} from "@/lib/tool-parts";
import { TopBar } from "@/components/TopBar";
import { AuthModal } from "@/components/AuthModal";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { CartPanel } from "@/components/CartPanel";
import { OrderTracker } from "@/components/OrderTracker";
import { ToolTracePill } from "@/components/ToolTracePill";
import { DishStrip, RestaurantStrip } from "@/components/InlineCatalogStrip";
import { ReceiptCard } from "@/components/ReceiptCard";
import { ChatComposer } from "@/components/ChatComposer";
import { MarkdownText } from "@/components/MarkdownText";

const TOKEN_STORAGE_KEY = "twiggy_genie_jwt";

interface SuggestionPill {
  id: string;
  label: string;
  prompt: string;
  language: "en" | "hinglish";
}

interface StatusFeedEvent {
  id: string;
  orderId: string;
  status: OrderStatus;
  text: string;
}

const STATUS_LABELS: Record<OrderStatus, string> = {
  PLACED: "Order placed",
  ACCEPTED: "Restaurant accepted",
  PREPARING: "Kitchen is preparing",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Order cancelled",
};

function Workbench({
  token,
  profile,
  onProfileUpdated,
  onSwitchSession,
  onLogout,
}: {
  token: string;
  profile: UserProfile;
  onProfileUpdated: (p: UserProfile) => void;
  onSwitchSession: (auth: AuthResponse) => void;
  onLogout: () => void;
}) {
  const [input, setInput] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "cart">("chat");

  const [cart, setCart] = useState<Cart | null>(null);
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [statusEvents, setStatusEvents] = useState<StatusFeedEvent[]>([]);

  const [suggestions, setSuggestions] = useState<SuggestionPill[]>([]);
  const [weatherLabel, setWeatherLabel] = useState<string>("");

  const seenStatusesRef = useRef<Set<string>>(new Set());
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }),
    [token]
  );

  const refreshCart = useCallback(async () => {
    try {
      const next = await getCart(token);
      setCart(next);
    } catch {
      // ignore transient cart refresh errors
    }
  }, [token]);

  const refreshOrders = useCallback(async () => {
    try {
      const res = await listOrders(token);
      const orders = res.orders || [];
      setRecentOrders(orders);
      if (orders.length > 0) {
        const live = orders.find(
          (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED"
        );
        if (live) {
          setSelectedOrderId((prev) => prev ?? live.id);
        }
      }
    } catch {
      // ignore transient errors
    }
  }, [token]);

  const { messages, sendMessage, setMessages, status, stop, error } = useChat({
    transport,
    onFinish: ({ message }) => {
      void refreshCart();
      void refreshOrders();
      for (const rawPart of message.parts) {
        const tool = normalizeToolPart(rawPart);
        if (tool && !tool.isError && tool.toolName === "place_order") {
          const oid = extractPlacedOrderId(tool.output);
          if (oid) {
            setSelectedOrderId(oid);
          }
        }
      }
    },
  });

  const isStreaming = status === "submitted" || status === "streaming";

  const activeOrderId = useMemo(() => {
    if (selectedOrderId) return selectedOrderId;
    for (const msg of [...messages].reverse()) {
      if (msg.role !== "assistant") continue;
      for (const rawPart of msg.parts) {
        const tool = normalizeToolPart(rawPart);
        if (tool && !tool.isError && tool.toolName === "place_order") {
          const oid = extractPlacedOrderId(tool.output);
          if (oid) return oid;
        }
      }
    }
    return null;
  }, [selectedOrderId, messages]);

  // Initial load for cart, orders, and contextual craving pills
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [c, o] = await Promise.all([getCart(token), listOrders(token)]);
        if (!active) return;
        setCart(c);
        const orders = o.orders || [];
        setRecentOrders(orders);
        const live = orders.find(
          (ord) => ord.status !== "DELIVERED" && ord.status !== "CANCELLED"
        );
        if (live) setSelectedOrderId((prev) => prev ?? live.id);
      } catch {
        // ignore transient errors
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    let active = true;
    fetch(
      `/api/suggestions?city=${encodeURIComponent(profile.city)}&diet=${encodeURIComponent(profile.diet)}`
    )
      .then((r) => r.json())
      .then(
        (data: {
          weather?: { label?: string };
          suggestions?: SuggestionPill[];
        }) => {
          if (!active) return;
          setSuggestions(data.suggestions || []);
          setWeatherLabel(data.weather?.label || "");
        }
      )
      .catch(() => {
        // leave empty gracefully
      });
    return () => {
      active = false;
    };
  }, [profile.city, profile.diet]);

  // Subscribe to live SSE updates for the active order
  useEffect(() => {
    if (!activeOrderId) return;
    const unsub = subscribeOrderStream(token, activeOrderId, {
      onStatus: (updated) => {
        setRecentOrders((prev) => {
          const idx = prev.findIndex((o) => o.id === updated.id);
          if (idx === -1) return [updated, ...prev];
          const copy = [...prev];
          copy[idx] = updated;
          return copy;
        });

        const key = `${updated.id}:${updated.status}`;
        if (!seenStatusesRef.current.has(key)) {
          seenStatusesRef.current.add(key);
          setStatusEvents((prev) => [
            ...prev,
            {
              id: key,
              orderId: updated.id,
              status: updated.status,
              text: `${updated.id} · ${STATUS_LABELS[updated.status] || updated.status}`,
            },
          ]);
        }
      },
    });
    return unsub;
  }, [activeOrderId, token]);

  // Optional Voice Auto-Speak (TTS) on completed Genie reply
  useEffect(() => {
    if (!ttsEnabled || status !== "ready") return;
    const last = [...messages].reverse().find((m) => m.role === "assistant");
    if (!last || last.id === lastSpokenMsgIdRef.current) return;
    const text = last.parts
      .filter((p) => p.type === "text")
      .map((p) => p.text)
      .join(" ")
      .replace(/[*`#]/g, "")
      .trim();
    if (!text) return;
    lastSpokenMsgIdRef.current = last.id;
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = "en-IN";
      window.speechSynthesis.speak(utt);
    } catch {
      // ignore unsupported TTS environments
    }
  }, [messages, status, ttsEnabled]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, statusEvents, isStreaming]);

  const handleSend = useCallback(
    (text: string) => {
      setInput("");
      setMobileTab("chat");
      void sendMessage({ text });
    },
    [sendMessage]
  );

  const handleNewChat = () => {
    setMessages([]);
    setStatusEvents([]);
    setInput("");
  };

  const handleAddDish = async (dishId: string) => {
    setBusyDishId(dishId);
    try {
      const updated = await addToCart(token, { dish_id: dishId, quantity: 1 });
      setCart(updated);
    } finally {
      setBusyDishId(null);
    }
  };

  const handleUpdateQty = async (dishId: string, nextQty: number) => {
    setBusyDishId(dishId);
    try {
      const updated = await addToCart(token, {
        dish_id: dishId,
        quantity: Math.max(0, nextQty),
        mode: "set",
      });
      setCart(updated);
    } catch {
      void refreshCart();
    } finally {
      setBusyDishId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    setCancellingId(orderId);
    try {
      const updated = await cancelOrder(token, orderId);
      setRecentOrders((prev) =>
        prev.map((o) => (o.id === updated.id ? updated : o))
      );
    } finally {
      setCancellingId(null);
    }
  };

  const handleConfirmReceipt = (receipt: PreviewReceiptData) => {
    if (receipt.requires_high_value_confirmation) {
      handleSend(
        `Yes, I explicitly confirm the high-value order over ₹2,000 (₹${receipt.total_inr}, confirmation_id: ${receipt.confirmation_id}). Place the order with confirm_high_value=true.`
      );
    } else {
      handleSend(
        `Yes, confirm and place the order (₹${receipt.total_inr}, confirmation_id: ${receipt.confirmation_id}).`
      );
    }
  };

  const activeOrder =
    recentOrders.find((o) => o.id === activeOrderId) || null;
  const cartCount =
    cart?.items.reduce((acc, item) => acc + item.quantity, 0) ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5]">
      <TopBar
        profile={profile}
        ttsEnabled={ttsEnabled}
        onToggleTTS={() => {
          setTtsEnabled((v) => {
            if (v && typeof window !== "undefined") {
              window.speechSynthesis?.cancel();
            }
            return !v;
          });
        }}
        onNewChat={handleNewChat}
        onOpenProfile={() => setProfileOpen(true)}
      />

      {/* Mobile tab switcher */}
      <div className="flex border-b border-[#E7E5E4] bg-[#FFFFFF] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold ${
            mobileTab === "chat"
              ? "border-b-2 border-[#E85D04] text-[#1C1917]"
              : "text-[#57534E]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Genie
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("cart")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-semibold ${
            mobileTab === "cart"
              ? "border-b-2 border-[#E85D04] text-[#1C1917]"
              : "text-[#57534E]"
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Cart
          {cartCount > 0 && (
            <span className="rounded-full bg-[#E85D04] px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
              {cartCount}
            </span>
          )}
        </button>
      </div>

      {/* Asymmetric 62% / 38% Desktop Workbench */}
      <div className="flex flex-1">
        {/* Left Pane: 62% Genie Chat Workbench */}
        <main
          className={`flex min-h-[calc(100vh-56px)] flex-1 flex-col lg:w-[62%] lg:flex-none ${
            mobileTab === "cart" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-6">
            <div className="mx-auto max-w-[680px]">
              {/* Empty State */}
              {messages.length === 0 ? (
                <div className="pt-10 sm:pt-16">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#57534E]">
                    {weatherLabel && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#F3F0EA] px-2.5 py-1 font-mono text-[11px] tabular-nums">
                        <CloudSun className="h-3.5 w-3.5 text-[#E85D04]" />
                        {weatherLabel} · {profile.city}
                      </span>
                    )}
                  </div>

                  <h1
                    className="mt-4 text-3xl font-bold tracking-[-0.03em] text-[#1C1917] sm:text-[34px]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    What are you craving?
                  </h1>

                  <div className="mt-6 flex flex-wrap gap-2">
                    {suggestions.map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => handleSend(pill.prompt)}
                        className={`rounded-full border px-4 py-2 text-[13px] font-medium transition-colors ${
                          pill.language === "hinglish"
                            ? "border-[#E85D04]/35 bg-[#FFF7ED] text-[#E85D04] hover:border-[#E85D04]"
                            : "border-[#E7E5E4] bg-[#FFFFFF] text-[#1C1917] hover:border-[#E85D04] hover:text-[#E85D04]"
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-6">
                  {messages.map((msg) => {
                    if (msg.role === "user") {
                      const text = msg.parts
                        .filter((p) => p.type === "text")
                        .map((p) => p.text)
                        .join("");
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[82%] rounded-2xl rounded-br-sm bg-[#F3F0EA] px-4 py-2.5 text-[14px] leading-relaxed text-[#1C1917]">
                            {text}
                          </div>
                        </div>
                      );
                    }

                    // Assistant message: render text, tool trace pills, inline catalog strips, receipt card
                    const tools = msg.parts
                      .map((p) => normalizeToolPart(p))
                      .filter((t): t is NonNullable<typeof t> => t !== null);
                    const textBlocks = msg.parts.filter(
                      (p) => p.type === "text" && p.text.trim() !== ""
                    );

                    return (
                      <div key={msg.id} className="space-y-2">
                        {tools.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {tools.map((tool) => (
                              <ToolTracePill key={tool.toolCallId} tool={tool} />
                            ))}
                          </div>
                        )}

                        {tools.map((tool) => {
                          if (tool.isError) return null;
                          if (tool.toolName === "search_restaurants") {
                            const rests = extractRestaurants(tool.output);
                            if (rests.length === 0) return null;
                            return (
                              <RestaurantStrip
                                key={`rest-${tool.toolCallId}`}
                                restaurants={rests}
                                onInspectMenu={(r) =>
                                  handleSend(`Show me the safe menu for ${r.name} (${r.id})`)
                                }
                              />
                            );
                          }
                          if (tool.toolName === "get_menu") {
                            const menu = extractMenuDishes(tool.output);
                            if (!menu || menu.dishes.length === 0) return null;
                            return (
                              <DishStrip
                                key={`menu-${tool.toolCallId}`}
                                restaurantName={menu.restaurantName}
                                dishes={menu.dishes}
                                onAddDish={handleAddDish}
                              />
                            );
                          }
                          if (tool.toolName === "preview_order") {
                            const receipt = extractReceipt(tool.output);
                            if (!receipt) return null;
                            return (
                              <ReceiptCard
                                key={`rec-${tool.toolCallId}`}
                                receipt={receipt}
                                disabled={isStreaming}
                                onConfirm={handleConfirmReceipt}
                              />
                            );
                          }
                          return null;
                        })}

                        {textBlocks.map((p, idx) =>
                          p.type === "text" ? (
                            <MarkdownText key={`${msg.id}-t-${idx}`} text={p.text} />
                          ) : null
                        )}
                      </div>
                    );
                  })}

                  {/* Concise live SSE status pills */}
                  {statusEvents.map((ev) => (
                    <div key={ev.id} className="flex justify-center">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E5E4] bg-[#FFFFFF] px-3 py-1 font-mono text-[11px] font-medium text-[#1C1917] tabular-nums">
                        <Sparkles className="h-3 w-3 text-[#E85D04]" />
                        {ev.text}
                      </span>
                    </div>
                  ))}

                  {status === "submitted" && (
                    <div className="flex items-center gap-2 font-mono text-xs text-[#57534E]">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#E85D04]" />
                      Thinking…
                    </div>
                  )}

                  {error && (
                    <div className="flex items-center gap-2 rounded-lg border border-[#F59E0B]/40 bg-[#FFFBEB] px-3 py-2 text-xs font-medium text-[#B45309]">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      {error.message}
                    </div>
                  )}
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          </div>

          <ChatComposer
            value={input}
            onChange={setInput}
            onSubmit={handleSend}
            onStop={stop}
            isStreaming={isStreaming}
          />
        </main>

        {/* Right Pane: 38% Sticky #FFFFFF Panel */}
        <aside
          className={`w-full border-l border-[#E7E5E4] bg-[#FFFFFF] lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-56px)] lg:w-[38%] lg:overflow-y-auto ${
            mobileTab === "chat" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Server Guardrail Shield Strip */}
          <div className="flex items-center gap-2 border-b border-[#E7E5E4] bg-[#FAF8F5] px-5 py-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#15803D]" />
            <span className="truncate font-mono text-[11px] font-medium text-[#1C1917] tabular-nums">
              Enforced in Go · {formatDietLabel(profile.diet)}
              {profile.allergens.length > 0
                ? ` · Blocked: ${profile.allergens.map(formatAllergenLabel).join(", ")}`
                : " · No allergens"}
            </span>
          </div>

          <CartPanel
            cart={cart}
            busyDishId={busyDishId}
            onUpdateQty={handleUpdateQty}
            onPreviewOrder={() =>
              handleSend("Preview my current cart and show me the receipt.")
            }
          />

          <OrderTracker
            activeOrder={activeOrder}
            recentOrders={recentOrders}
            cancellingId={cancellingId}
            onCancelOrder={handleCancelOrder}
            onSelectOrder={(ord) => setSelectedOrderId(ord.id)}
          />
        </aside>
      </div>

      <ProfileDrawer
        open={profileOpen}
        token={token}
        profile={profile}
        onClose={() => setProfileOpen(false)}
        onProfileUpdated={onProfileUpdated}
        onSwitchSession={onSwitchSession}
        onLogout={onLogout}
      />
    </div>
  );
}

export default function HomePage() {
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);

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

  const handleAuthenticated = (auth: AuthResponse) => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
    setToken(auth.token);
    setProfile(auth.profile);
  };

  const handleLogout = () => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setProfile(null);
  };

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF8F5]">
        <span className="font-mono text-xs text-[#57534E]">Loading Twiggy Genie…</span>
      </div>
    );
  }

  if (!token || !profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F5]">
        <TopBar
          profile={null}
          ttsEnabled={false}
          onToggleTTS={() => {}}
          onNewChat={() => {}}
          onOpenProfile={() => {}}
        />
        <AuthModal onAuthenticated={handleAuthenticated} />
      </div>
    );
  }

  return (
    <Workbench
      key={profile.user_id}
      token={token}
      profile={profile}
      onProfileUpdated={setProfile}
      onSwitchSession={handleAuthenticated}
      onLogout={handleLogout}
    />
  );
}
