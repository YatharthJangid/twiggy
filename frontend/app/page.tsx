"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { motion, AnimatePresence } from "framer-motion";
import {
  CloudSun,
  ShoppingBag,
  MessageSquare,
  AlertTriangle,
  RotateCcw,
  ArrowRight,
  Star,
} from "lucide-react";
import { getOrder, searchRestaurants, type RestaurantSummary } from "@/lib/api";
import { useApp } from "@/lib/store";
import {
  extractMenuDishes,
  extractPlacedOrderId,
  extractReceipt,
  extractRestaurants,
  normalizeToolPart,
  type PreviewReceiptData,
} from "@/lib/tool-parts";
import { AppShell } from "@/components/AppShell";
import { CartPanel } from "@/components/CartPanel";
import { OrderTracker, getStatusHeadline } from "@/components/OrderTracker";
import { ToolTraceAccordion } from "@/components/ToolTraceAccordion";
import {
  DishGrid,
  InlineMenuPanel,
  RestaurantGrid,
} from "@/components/InlineCatalogStrip";
import { ReceiptCard } from "@/components/ReceiptCard";
import { ChatComposer } from "@/components/ChatComposer";
import { MarkdownText } from "@/components/MarkdownText";

interface SuggestionPill {
  id: string;
  label: string;
  prompt: string;
  language: "en" | "hinglish";
}

function GenieWorkbench() {
  const {
    token,
    profile,
    cart,
    busyDishId,
    recentOrders,
    activeOrder,
    cancellingId,
    basketOpen,
    setBasketOpen,
    toggleBasket,
    ttsEnabled,
    setSelectedOrderId,
    showOrderSuccess,
    refreshCart,
    refreshOrders,
    addDishToCart,
    updateCartItemQty,
    cancelActiveOrder,
    startGroupOrder,
  } = useApp();

  const [input, setInput] = useState("");
  const [mobileTab, setMobileTab] = useState<"chat" | "cart">("chat");
  const [suggestions, setSuggestions] = useState<SuggestionPill[]>([]);
  const [weatherLabel, setWeatherLabel] = useState<string>("");
  const [openNow, setOpenNow] = useState<RestaurantSummary[]>([]);
  const [inlineMenuRestId, setInlineMenuRestId] = useState<string | null>(null);
  const [inlineMenuAnchor, setInlineMenuAnchor] = useState<string>("empty");

  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const authToken = token || "";
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      }),
    [authToken]
  );

  const { messages, sendMessage, status, stop, error } = useChat({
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
            if (authToken) {
              getOrder(authToken, oid)
                .then((order) => showOrderSuccess(order))
                .catch(() => {});
            }
          }
        }
      }
    },
  });

  // Abort any active stream on unmount (e.g. New chat reset)
  useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  const isStreaming = status === "submitted" || status === "streaming";

  // Track active unconsumed receipt for Single Primary CTA Rule
  const { latestPendingReceiptId, receiptPending } = useMemo(() => {
    let latestPreviewIdx = -1;
    let latestPreviewConfId: string | null = null;
    let latestPlaceIdx = -1;

    messages.forEach((msg, mIdx) => {
      if (msg.role !== "assistant") return;
      for (const rawPart of msg.parts) {
        const tool = normalizeToolPart(rawPart);
        if (!tool || tool.isError) continue;
        if (tool.toolName === "preview_order") {
          const rec = extractReceipt(tool.output);
          if (rec) {
            latestPreviewIdx = mIdx;
            latestPreviewConfId = rec.confirmation_id;
          }
        } else if (tool.toolName === "place_order") {
          latestPlaceIdx = mIdx;
        }
      }
    });

    const isPending =
      latestPreviewConfId !== null &&
      latestPreviewIdx > latestPlaceIdx &&
      (cart?.items.length ?? 0) > 0;

    return {
      latestPendingReceiptId: isPending ? latestPreviewConfId : null,
      receiptPending: isPending,
    };
  }, [messages, cart]);

  // Fetch live weather/time craving pills + Open now in <City> 2x3 grid
  useEffect(() => {
    if (!profile || !token) return;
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
      .catch(() => {});

    searchRestaurants(token, {
      city: profile.city,
      open_only: true,
      limit: 6,
    })
      .then((res) => {
        if (active) setOpenNow(res.restaurants || []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [profile, token]);

  // Optional Voice Auto-Speak (TTS)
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
      // ignore unsupported TTS
    }
  }, [messages, status, ttsEnabled]);

  useEffect(() => {
    if (messages.length > 0) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isStreaming]);

  const handleSend = useCallback(
    (text: string) => {
      setInput("");
      setMobileTab("chat");
      void sendMessage({ text });
    },
    [sendMessage]
  );

  const handleConfirmReceipt = (receipt: PreviewReceiptData) => {
    if (receipt.requires_high_value_confirmation) {
      handleSend("Yes, confirm and place this high-value order over ₹2,000.");
    } else {
      handleSend("Yes, confirm and place the order.");
    }
  };

  if (!profile || !token) return null;

  const cartCount =
    cart?.items.reduce((acc, item) => acc + item.quantity, 0) ?? 0;
  const lastPastOrder = recentOrders[0] || null;
  const shortTemp = weatherLabel.split("·").pop()?.trim() || weatherLabel;

  return (
    <>
      {/* Mobile tab switcher */}
      <div className="flex border-b border-[#EEEEEE] bg-[#FFFFFF] lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("chat")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold ${
            mobileTab === "chat"
              ? "border-b-2 border-[#000000] text-[#000000]"
              : "text-[#545454]"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Genie
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("cart")}
          className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-[13px] font-semibold ${
            mobileTab === "cart"
              ? "border-b-2 border-[#000000] text-[#000000]"
              : "text-[#545454]"
          }`}
        >
          <ShoppingBag className="h-3.5 w-3.5" />
          Basket
          {cartCount > 0 && (
            <span className="rounded-full bg-[#000000] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#FFFFFF] tabular-nums">
              {cartCount}
            </span>
          )}
        </button>
      </div>

      {/* Fluid Collapsible Split Layout */}
      <div className="relative flex flex-1 overflow-x-clip">
        {/* Left Pane: Genie Answer & Ordering Stream (fluidly expands when basket collapses) */}
        <main
          className={`relative flex min-h-[calc(100vh-56px)] min-w-0 flex-1 flex-col ${
            mobileTab === "cart" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Floating Basket Pill when right pane is collapsed on desktop */}
          <AnimatePresence>
            {!basketOpen && (
              <motion.button
                type="button"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                onClick={toggleBasket}
                className="fixed right-5 top-[72px] z-20 hidden items-center gap-2 rounded-full bg-[#000000] px-4 py-2.5 text-[13px] font-semibold text-[#FFFFFF] shadow-[0_6px_20px_rgba(0,0,0,0.14)] transition-colors hover:bg-[#1F1F1F] lg:inline-flex"
              >
                <ShoppingBag className="h-4 w-4" />
                <span className="tabular-nums">
                  {cartCount > 0
                    ? `Basket · ${cartCount} ${cartCount === 1 ? "item" : "items"} · ₹${cart?.total_inr ?? 0}`
                    : "Basket"}
                </span>
              </motion.button>
            )}
          </AnimatePresence>

          <div className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
            <div className="mx-auto max-w-[740px]">
              {messages.length === 0 ? (
                <div className="pt-8 sm:pt-12">
                  <h1
                    className="text-[32px] font-bold leading-tight tracking-[-0.03em] text-[#000000] sm:text-[38px]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    What are you craving in {profile.city}?
                  </h1>

                  {/* 4 Weather / Time Craving Pills (clean DM Sans — no font-mono) */}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {suggestions.map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => handleSend(pill.prompt)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#F6F6F6] px-4 py-2.5 text-[13.5px] font-medium text-[#000000] transition-colors hover:bg-[#EEEEEE]"
                      >
                        {pill.id === "weather" && shortTemp && (
                          <>
                            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#000000] tabular-nums">
                              <CloudSun className="h-3.5 w-3.5 text-[#545454]" />
                              {shortTemp}
                            </span>
                            <span className="h-3.5 w-px bg-[#D4D4D4]" />
                          </>
                        )}
                        <span>{pill.label}</span>
                      </button>
                    ))}

                    {lastPastOrder && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSend(
                            `Order again from ${lastPastOrder.restaurant_name || "my last restaurant"}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#EEEEEE] bg-[#FFFFFF] px-4 py-2.5 text-[13.5px] font-medium text-[#000000] transition-colors hover:bg-[#F6F6F6]"
                      >
                        <RotateCcw className="h-3.5 w-3.5 text-[#545454]" />
                        <span>
                          Order again ·{" "}
                          {lastPastOrder.restaurant_name || "Last order"}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Open Now in <City> 2x3 Storefront Preview */}
                  {openNow.length > 0 && (
                    <div className="mt-10">
                      <div className="mb-3 flex items-center justify-between">
                        <h2
                          className="text-[18px] font-bold tracking-[-0.02em] text-[#000000]"
                          style={{ fontFamily: "var(--font-display)" }}
                        >
                          Open now in {profile.city}
                        </h2>
                        <Link
                          href="/browse"
                          className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#545454] transition-colors hover:text-[#000000]"
                        >
                          Browse all
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {openNow.map((r) => {
                          const selected =
                            inlineMenuRestId === r.id &&
                            inlineMenuAnchor === "empty";
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                if (selected) {
                                  setInlineMenuRestId(null);
                                } else {
                                  setInlineMenuRestId(r.id);
                                  setInlineMenuAnchor("empty");
                                }
                              }}
                              className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-colors ${
                                selected
                                  ? "border-[#000000] bg-[#FAFAFA]"
                                  : "border-[#EEEEEE] bg-[#FFFFFF] hover:border-[#D4D4D4] hover:bg-[#FAFAFA]"
                              }`}
                            >
                              <div>
                                <div
                                  className="truncate text-[15px] font-bold tracking-[-0.015em] text-[#000000]"
                                  style={{ fontFamily: "var(--font-display)" }}
                                >
                                  {r.name}
                                </div>
                                <div className="mt-0.5 text-[12.5px] text-[#545454]">
                                  {r.cuisine}
                                </div>
                              </div>
                              <div className="mt-3 flex items-center gap-1.5 text-[12.5px] text-[#545454] tabular-nums">
                                <span className="inline-flex items-center gap-0.5 font-medium text-[#111111]">
                                  <Star className="h-3 w-3 fill-[#111111] text-[#111111]" />
                                  {r.rating.toFixed(1)}
                                </span>
                                <span>·</span>
                                <span>{r.min_eta_minutes} min</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <AnimatePresence>
                        {inlineMenuRestId && inlineMenuAnchor === "empty" && (
                          <InlineMenuPanel
                            key={`inline-${inlineMenuRestId}`}
                            token={token}
                            restaurantId={inlineMenuRestId}
                            cart={cart}
                            onClose={() => setInlineMenuRestId(null)}
                            onAddDish={async (dishId, opts) => {
                              await addDishToCart(dishId, opts);
                            }}
                            onUpdateQty={updateCartItemQty}
                          />
                        )}
                      </AnimatePresence>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-7">
                  {messages.map((msg) => {
                    if (msg.role === "user") {
                      const text = msg.parts
                        .filter((p) => p.type === "text")
                        .map((p) => p.text)
                        .join("");
                      return (
                        <div key={msg.id} className="flex justify-end">
                          <div className="max-w-[80%] rounded-3xl bg-[#F3F3F3] px-4 py-2.5 text-[15px] leading-relaxed text-[#000000]">
                            {text}
                          </div>
                        </div>
                      );
                    }

                    const tools = msg.parts
                      .map((p) => normalizeToolPart(p))
                      .filter((t): t is NonNullable<typeof t> => t !== null);
                    const textBlocks = msg.parts.filter(
                      (p) => p.type === "text" && p.text.trim() !== ""
                    );

                    return (
                      <div key={msg.id} className="space-y-2.5">
                        <ToolTraceAccordion
                          tools={tools}
                          defaultCity={profile.city}
                        />

                        {textBlocks.map((p, idx) =>
                          p.type === "text" ? (
                            <MarkdownText
                              key={`${msg.id}-t-${idx}`}
                              text={p.text}
                            />
                          ) : null
                        )}

                        {tools.map((tool) => {
                          if (tool.isError) return null;
                          if (tool.toolName === "search_restaurants") {
                            const rests = extractRestaurants(tool.output);
                            if (rests.length === 0) return null;
                            return (
                              <div key={`rest-${tool.toolCallId}`}>
                                <RestaurantGrid
                                  restaurants={rests}
                                  activeRestaurantId={
                                    inlineMenuAnchor === tool.toolCallId
                                      ? inlineMenuRestId
                                      : null
                                  }
                                  onSelectRestaurant={(r) => {
                                    if (
                                      inlineMenuRestId === r.id &&
                                      inlineMenuAnchor === tool.toolCallId
                                    ) {
                                      setInlineMenuRestId(null);
                                    } else {
                                      setInlineMenuRestId(r.id);
                                      setInlineMenuAnchor(tool.toolCallId);
                                    }
                                  }}
                                />
                                <AnimatePresence>
                                  {inlineMenuRestId &&
                                    inlineMenuAnchor === tool.toolCallId && (
                                      <InlineMenuPanel
                                        key={`menu-${inlineMenuRestId}`}
                                        token={token}
                                        restaurantId={inlineMenuRestId}
                                        cart={cart}
                                        onClose={() => setInlineMenuRestId(null)}
                                        onAddDish={async (dishId, opts) => {
                                          await addDishToCart(dishId, opts);
                                        }}
                                        onUpdateQty={updateCartItemQty}
                                      />
                                    )}
                                </AnimatePresence>
                              </div>
                            );
                          }
                          if (tool.toolName === "get_menu") {
                            const menu = extractMenuDishes(tool.output);
                            if (!menu || menu.dishes.length === 0) return null;
                            return (
                              <DishGrid
                                key={`menu-${tool.toolCallId}`}
                                restaurantName={menu.restaurantName}
                                dishes={menu.dishes}
                                cart={cart}
                                onAddDish={async (dishId, opts) => {
                                  await addDishToCart(dishId, opts);
                                }}
                                onUpdateQty={updateCartItemQty}
                              />
                            );
                          }
                          if (tool.toolName === "preview_order") {
                            const receipt = extractReceipt(tool.output);
                            if (!receipt) return null;
                            const isActiveReceipt =
                              receipt.confirmation_id === latestPendingReceiptId;
                            return (
                              <ReceiptCard
                                key={`rec-${tool.toolCallId}`}
                                receipt={receipt}
                                consumed={!isActiveReceipt}
                                disabled={isStreaming}
                                onConfirm={handleConfirmReceipt}
                              />
                            );
                          }
                          return null;
                        })}
                      </div>
                    );
                  })}

                  {/* Single in-place-updating live order status pill */}
                  {activeOrder &&
                    activeOrder.status !== "DELIVERED" &&
                    activeOrder.status !== "CANCELLED" && (
                      <div className="flex justify-start">
                        <button
                          type="button"
                          onClick={() => {
                            setBasketOpen(true);
                            setMobileTab("cart");
                          }}
                          className="inline-flex items-center gap-2 rounded-full bg-[#E6F5EC] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#05944F] transition-opacity hover:opacity-90"
                        >
                          <span className="h-2 w-2 animate-pulse rounded-full bg-[#05944F]" />
                          <span>{getStatusHeadline(activeOrder.status)}</span>
                          <span className="text-[12px] font-medium tabular-nums opacity-85">
                            · {activeOrder.eta_minutes} min
                          </span>
                        </button>
                      </div>
                    )}

                  {status === "submitted" && (
                    <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#545454]">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#000000]" />
                      Searching…
                    </div>
                  )}

                  {error && (
                    <div className="flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-3.5 py-2.5 text-[12.5px] font-medium text-[#B45309]">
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

        {/* Right Pane: Smoothly Collapsible Sticky Basket & Order Tracker */}
        <motion.aside
          initial={false}
          animate={{
            width: basketOpen ? "36%" : "0px",
            opacity: basketOpen ? 1 : 0,
          }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className={`hidden shrink-0 overflow-hidden bg-[#FFFFFF] lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-56px)] ${
            basketOpen ? "border-l border-[#EEEEEE]" : "border-l-0"
          }`}
        >
          <div className="h-full w-full min-w-[340px] overflow-y-auto">
            <CartPanel
              cart={cart}
              busyDishId={busyDishId}
              receiptPending={receiptPending}
              onUpdateQty={(dishId, qty) => void updateCartItemQty(dishId, qty)}
              onPreviewOrder={() =>
                handleSend("Preview my current basket and show the order summary.")
              }
              onStartGroupOrder={
                cart?.restaurant_id
                  ? async () => {
                      await startGroupOrder(cart.restaurant_id!, true);
                    }
                  : undefined
              }
              onCollapse={() => setBasketOpen(false)}
            />

            <OrderTracker
              activeOrder={activeOrder}
              recentOrders={recentOrders}
              cancellingId={cancellingId}
              onCancelOrder={(id) => void cancelActiveOrder(id)}
              onSelectOrder={(ord) => setSelectedOrderId(ord.id)}
            />
          </div>
        </motion.aside>

        {/* Mobile Basket Tab */}
        {mobileTab === "cart" && (
          <aside className="w-full bg-[#FFFFFF] lg:hidden">
            <CartPanel
              cart={cart}
              busyDishId={busyDishId}
              receiptPending={receiptPending}
              onUpdateQty={(dishId, qty) => void updateCartItemQty(dishId, qty)}
              onPreviewOrder={() =>
                handleSend("Preview my current basket and show the order summary.")
              }
              onStartGroupOrder={
                cart?.restaurant_id
                  ? async () => {
                      await startGroupOrder(cart.restaurant_id!, true);
                    }
                  : undefined
              }
            />
            <OrderTracker
              activeOrder={activeOrder}
              recentOrders={recentOrders}
              cancellingId={cancellingId}
              onCancelOrder={(id) => void cancelActiveOrder(id)}
              onSelectOrder={(ord) => setSelectedOrderId(ord.id)}
            />
          </aside>
        )}
      </div>
    </>
  );
}

function HomeContent() {
  const { profile, chatResetKey } = useApp();
  return <GenieWorkbench key={`${profile?.user_id || "anon"}-${chatResetKey}`} />;
}

export default function HomePage() {
  return (
    <AppShell>
      <HomeContent />
    </AppShell>
  );
}
