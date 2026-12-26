"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Users,
  Clock,
  Star,
  Plus,
  Minus,
  Copy,
  Check,
  Loader2,
  AlertTriangle,
  Flame,
} from "lucide-react";
import {
  addGroupOrderItem,
  checkoutGroupOrder,
  getGroupOrder,
  placeGroupOrder,
  subscribeGroupStream,
  type GroupMenuDish,
  type GroupOrder,
  type PreviewOrderResponse,
} from "@/lib/api";
import { useApp } from "@/lib/store";
import { AppShell } from "@/components/AppShell";
import { FssaiMark, JainPill } from "@/components/FssaiMark";

const ALLERGEN_LABELS: Record<string, string> = {
  peanut: "peanuts",
  tree_nut: "tree nuts",
  egg: "eggs",
  dairy: "dairy",
  gluten: "gluten",
  soy: "soy",
  shellfish: "shellfish",
};

const DIET_LABELS: Record<string, string> = {
  veg: "Veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
  nonveg: "Non-Veg",
};

function getHostBlockMessage(
  dish: GroupMenuDish,
  hostFirstName: string,
  hostDiet?: string
): string {
  if (dish.blocked_reason === "ALLERGEN_VIOLATION" || dish.blocked_allergen) {
    const key = (dish.blocked_allergen || "").toLowerCase();
    const allergenHuman = ALLERGEN_LABELS[key] || key.replace(/_/g, " ") || "an ingredient";
    return `Oops, looks like ${hostFirstName} is allergic to ${allergenHuman} 🤷‍♀️`;
  }
  const dietLabel = DIET_LABELS[hostDiet || ""] || "their diet";
  return `Oops, looks like ${hostFirstName} sticks to ${dietLabel} 🤷‍♀️`;
}

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");
}

function GroupOrderContent() {
  const params = useParams<{ code: string }>();
  const router = useRouter();
  const code = (params.code || "").toUpperCase();
  const { token, profile, setSelectedOrderId, showOrderSuccess, refreshOrders } = useApp();

  const [group, setGroup] = useState<GroupOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customName, setCustomName] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [busyDishId, setBusyDishId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [preview, setPreview] = useState<PreviewOrderResponse | null>(null);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [placeBusy, setPlaceBusy] = useState(false);

  const loading = !group && !error;
  const participantName = customName || savedName || profile?.name || "";

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      const saved = window.localStorage.getItem(`twiggy_group_name_${code}`);
      if (saved) setSavedName(saved);
    });
    return () => {
      active = false;
    };
  }, [code]);

  useEffect(() => {
    let active = true;
    getGroupOrder(code)
      .then((g) => {
        if (active) setGroup(g);
      })
      .catch((err) => {
        if (active)
          setError(err instanceof Error ? err.message : "Group order not found");
      });

    const unsub = subscribeGroupStream(code, {
      onUpdate: (updated) => {
        if (active) setGroup(updated);
      },
    });
    return () => {
      active = false;
      unsub();
    };
  }, [code]);

  const isHost = Boolean(
    profile && group && profile.user_id === group.host_user_id
  );

  const handleSetName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) return;
    setCustomName(cleaned);
    window.localStorage.setItem(`twiggy_group_name_${code}`, cleaned);
  };

  const myParticipant = group?.participants.find(
    (p) => p.name.toLowerCase() === participantName.toLowerCase()
  );

  const handleSetDishQty = async (dish: GroupMenuDish, nextQty: number) => {
    if (!participantName || !group || group.status !== "OPEN") return;
    setBusyDishId(dish.id);
    setError(null);
    try {
      const updated = await addGroupOrderItem(code, {
        participant_name: participantName,
        dish_id: dish.id,
        quantity: Math.max(0, nextQty),
        mode: "set",
      });
      setGroup(updated);
      setPreview(null); // reset preview if cart changed
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update item");
    } finally {
      setBusyDishId(null);
    }
  };

  const handleHostCheckout = async () => {
    if (!token) return;
    setCheckoutBusy(true);
    setError(null);
    try {
      const prev = await checkoutGroupOrder(token, code);
      setPreview(prev);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleHostPlace = async () => {
    if (!token || !preview) return;
    setPlaceBusy(true);
    setError(null);
    try {
      const res = await placeGroupOrder(token, code, {
        confirmation_id: preview.confirmation_id,
        confirm_high_value: preview.requires_high_value_confirmation,
      });
      setGroup(res.group);
      setPreview(null);
      setSelectedOrderId(res.order.id);
      showOrderSuccess(res.order);
      await refreshOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place group order");
    } finally {
      setPlaceBusy(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center py-24 text-[14px] text-[#545454]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#000000]" />
        Loading group order…
      </div>
    );
  }

  if (!group) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-20 text-center">
        <h1
          className="text-[24px] font-bold text-[#000000]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Group order not found
        </h1>
        <p className="mt-2 text-[14px] text-[#545454]">
          {error || "Check the share link and try again."}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      {/* Friend Name Prompt (no login needed!) */}
      {!participantName && group.status === "OPEN" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/35 px-4">
          <form
            onSubmit={handleSetName}
            className="w-full max-w-[380px] rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-6"
          >
            <h2
              className="text-[20px] font-bold tracking-[-0.02em] text-[#000000]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Join {group.host_name}&apos;s group order
            </h2>
            <p className="mt-1 text-[13px] text-[#545454]">
              Ordering from {group.restaurant.name}. Enter your name to add dishes.
            </p>
            <input
              type="text"
              autoFocus
              required
              placeholder="Your name (e.g. Arya)"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="mt-4 w-full rounded-xl border border-transparent bg-[#F6F6F6] px-3.5 py-2.5 text-[14px] text-[#000000] focus:border-[#000000] focus:bg-[#FFFFFF] focus:outline-none"
            />
            <button
              type="submit"
              className="mt-4 w-full rounded-full bg-[#000000] py-3 text-[14px] font-semibold text-[#FFFFFF] hover:bg-[#1F1F1F]"
            >
              Join group basket
            </button>
          </form>
        </div>
      )}

      {/* Left: Restaurant Menu */}
      <main className="min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto max-w-[760px]">
          <div className="flex flex-col gap-3 border-b border-[#EEEEEE] pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#F6F6F6] px-3 py-1 text-[12px] font-semibold text-[#000000]">
                <Users className="h-3.5 w-3.5" />
                Group Order · {group.code}
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 text-[10px] ${
                    group.status === "OPEN"
                      ? "bg-[#E6F5EC] text-[#05944F]"
                      : "bg-[#EEEEEE] text-[#545454]"
                  }`}
                >
                  {group.status}
                </span>
              </div>
              <h1
                className="mt-2.5 text-[28px] font-bold tracking-[-0.03em] text-[#000000]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {group.restaurant.name}
              </h1>
              <div className="mt-1 flex items-center gap-2 text-[13.5px] text-[#545454] tabular-nums">
                <span>{group.restaurant.cuisine}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#111111]">
                  <Star className="h-3.5 w-3.5 fill-[#111111] text-[#111111]" />
                  {group.restaurant.rating.toFixed(1)}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {group.eta_minutes} min
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#F6F6F6] px-4 py-2 text-[13px] font-semibold text-[#000000] hover:bg-[#EEEEEE]"
            >
              {copied ? (
                <Check className="h-4 w-4 text-[#05944F]" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copied ? "Link copied" : "Share link"}
            </button>
          </div>

          {error && (
            <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#FEF3C7] px-4 py-3 text-[13px] font-medium text-[#B45309]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {/* Participant Avatar Strip */}
          {group.participants.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {group.participants.map((p) => (
                <span
                  key={p.name}
                  className="inline-flex items-center gap-2 rounded-full bg-[#F6F6F6] py-1 pl-1 pr-3 text-[12.5px] font-medium text-[#000000]"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#000000] text-[10px] font-bold text-[#FFFFFF]">
                    {initials(p.name)}
                  </span>
                  {p.name}
                </span>
              ))}
            </div>
          )}

          {/* 2-Column Dish Grid */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {group.menu.map((dish) => {
              const myQty =
                myParticipant?.items.find((i) => i.dish_id === dish.id)
                  ?.quantity ?? 0;
              const busy = busyDishId === dish.id;
              const isBlocked =
                dish.safe_for_host === false || dish.safe_for_user === false;
              const hostFirstName =
                (group.host_name || "the host").trim().split(/\s+/)[0] ||
                "the host";
              return (
                <div
                  key={dish.id}
                  aria-disabled={isBlocked || undefined}
                  className={`flex flex-col justify-between rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-4 transition-colors ${
                    isBlocked
                      ? "pointer-events-none select-none opacity-55"
                      : "hover:border-black/20"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-1.5">
                      <FssaiMark vegType={dish.veg_type} />
                      {dish.jain_friendly && <JainPill />}
                    </div>
                    <div
                      className="mt-2 text-[15.5px] font-semibold leading-snug tracking-[-0.015em] text-[#000000]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {dish.name}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[12.5px] text-[#545454] tabular-nums">
                      <span className="inline-flex items-center gap-0.5 font-medium text-[#111111]">
                        <Star className="h-3 w-3 fill-[#111111] text-[#111111]" />
                        {dish.rating.toFixed(1)}
                      </span>
                      {dish.spice_level > 0 && (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center">
                            {Array.from({
                              length: Math.min(dish.spice_level, 3),
                            }).map((_, i) => (
                              <Flame
                                key={i}
                                className="h-3 w-3 fill-[#D97706] text-[#D97706]"
                              />
                            ))}
                          </span>
                        </>
                      )}
                    </div>
                    {isBlocked && (
                      <p className="mt-2 text-[12px] font-medium leading-snug text-[#B45309]">
                        {getHostBlockMessage(dish, hostFirstName, group.host_diet)}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-[14.5px] font-semibold text-[#000000] tabular-nums">
                      ₹{dish.price}
                    </span>

                    {group.status === "OPEN" && (
                      isBlocked ? (
                        <button
                          type="button"
                          disabled
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EEEEEE] bg-[#F5F5F7] text-[#545454]"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      ) : myQty > 0 ? (
                        <div className="inline-flex items-center rounded-full bg-[#000000] text-[#FFFFFF]">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSetDishQty(dish, myQty - 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#1F1F1F]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-5 text-center text-[12.5px] font-semibold tabular-nums">
                            {myQty}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSetDishQty(dish, myQty + 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#1F1F1F]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || !participantName}
                          onClick={() => void handleSetDishQty(dish, 1)}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EEEEEE] bg-[#F5F5F7] text-[#000000] transition-colors hover:bg-[#E5E5E5] disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </main>

      {/* Right: Live Shared Basket Breakdown */}
      <aside className="w-full shrink-0 border-t border-[#EEEEEE] bg-[#FFFFFF] p-6 lg:sticky lg:top-14 lg:h-[calc(100vh-56px)] lg:w-[380px] lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div className="flex items-center justify-between">
          <h2
            className="text-[18px] font-bold tracking-[-0.02em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Shared Basket
          </h2>
          {participantName && (
            <span className="text-[12px] font-medium text-[#545454]">
              You: <strong className="text-[#000000]">{participantName}</strong>
            </span>
          )}
        </div>

        {group.status === "ORDERED" && (
          <div className="mt-4 rounded-2xl bg-[#E6F5EC] p-4 text-[13.5px] font-semibold text-[#05944F]">
            🛵 Order placed{" "}
            {isHost && (
              <button
                type="button"
                onClick={() => router.push("/orders")}
                className="underline"
              >
                Track live delivery
              </button>
            )}
          </div>
        )}

        {group.participants.length === 0 ? (
          <div className="mt-5 rounded-2xl bg-[#F6F6F6] px-5 py-10 text-center text-[13.5px] text-[#545454]">
            No items yet. Add dishes to start the shared basket.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#EEEEEE] border-y border-[#EEEEEE]">
            {group.participants.map((p) => (
              <div key={p.name} className="py-3.5">
                <div className="flex items-center justify-between text-[13.5px] font-bold text-[#000000]">
                  <span>{p.name}</span>
                  <span className="tabular-nums">₹{p.subtotal_inr}</span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {p.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-[12.5px] text-[#545454]"
                    >
                      <span className="truncate pr-2">
                        {item.quantity}× {item.dish_name}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        ₹{item.line_total_inr}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between">
          <span className="text-[14px] font-medium text-[#545454]">
            Group Total
          </span>
          <span className="text-[20px] font-bold text-[#000000] tabular-nums">
            ₹{group.total_inr}
          </span>
        </div>

        {/* Host-Only Checkout & Double Confirmation */}
        {isHost && group.status === "OPEN" && group.participants.length > 0 && (
          <div className="mt-5 space-y-3">
            {preview ? (
              <div className="rounded-2xl border border-[#E2E2E2] bg-[#F6F6F6] p-4">
                <div className="text-[13px] font-bold text-[#000000]">
                  Ready to place · ₹{preview.total_inr}
                </div>
                <div className="mt-1 text-[12px] text-[#545454]">
                  Delivering to {preview.delivery_address} · {preview.eta_minutes} min
                </div>
                {preview.requires_high_value_confirmation && (
                  <div className="mt-2.5 rounded-lg bg-[#FEF3C7] px-3 py-2 text-[11.5px] font-medium text-[#B45309]">
                    Group total exceeds ₹2,000 — click below to explicitly confirm.
                  </div>
                )}
                <button
                  type="button"
                  disabled={placeBusy}
                  onClick={() => void handleHostPlace()}
                  className="mt-3 w-full rounded-full bg-[#000000] py-3 text-[13.5px] font-semibold text-[#FFFFFF] hover:bg-[#1F1F1F] disabled:opacity-50"
                >
                  {placeBusy
                    ? "Placing…"
                    : preview.requires_high_value_confirmation
                      ? `Confirm High-Value Order · ₹${preview.total_inr}`
                      : `Confirm & Place Group Order · ₹${preview.total_inr}`}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={checkoutBusy}
                onClick={() => void handleHostCheckout()}
                className="w-full rounded-full bg-[#000000] py-3.5 text-[14px] font-semibold text-[#FFFFFF] hover:bg-[#1F1F1F] disabled:opacity-50"
              >
                {checkoutBusy
                  ? "Checking guardrails…"
                  : "Preview & Checkout Group Order"}
              </button>
            )}
          </div>
        )}

        {!isHost && group.status === "OPEN" && (
          <div className="mt-4 rounded-xl bg-[#F6F6F6] px-4 py-3 text-[12.5px] text-[#545454]">
            Waiting for <strong className="text-[#000000]">{group.host_name}</strong> to check out the group order.
          </div>
        )}
      </aside>
    </div>
  );
}

export default function GroupOrderPage() {
  return (
    <AppShell requireAuth={false}>
      <GroupOrderContent />
    </AppShell>
  );
}
