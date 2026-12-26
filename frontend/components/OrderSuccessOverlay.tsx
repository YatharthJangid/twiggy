"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Order } from "@/lib/api";

interface OrderSuccessOverlayProps {
  order: Order | null;
  playSound: boolean;
  onDismiss: () => void;
}

function playSuccessChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 587.33, start: 0, dur: 0.18 }, // D5
      { freq: 880.0, start: 0.11, dur: 0.34 }, // A5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.11, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.dur
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // ignore autoplay / audio errors gracefully
  }
}

export function OrderSuccessOverlay({
  order,
  playSound,
  onDismiss,
}: OrderSuccessOverlayProps) {
  useEffect(() => {
    if (!order) return;

    if (playSound) {
      playSuccessChime();
    }

    const timer = window.setTimeout(onDismiss, 2300);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [order, playSound, onDismiss]);

  return (
    <AnimatePresence>
      {order && (
        <motion.div
          key={order.id}
          role="dialog"
          aria-live="polite"
          aria-label="Order placed"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          onClick={onDismiss}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-[#FFFFFF]/95 px-6 text-center backdrop-blur-sm"
        >
          {/* Wise / UPI-style confirmation seal with concentric ripple rings */}
          <div className="relative flex h-[140px] w-[140px] items-center justify-center">
            <motion.span
              initial={{ scale: 0.65, opacity: 0.45 }}
              animate={{ scale: 1.55, opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeOut" }}
              className="absolute h-[88px] w-[88px] rounded-full border-2 border-[#05944F]/35"
            />
            <motion.span
              initial={{ scale: 0.65, opacity: 0.35 }}
              animate={{ scale: 1.9, opacity: 0 }}
              transition={{ duration: 1.35, delay: 0.14, ease: "easeOut" }}
              className="absolute h-[88px] w-[88px] rounded-full bg-[#05944F]/12"
            />
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 20 }}
              className="relative flex h-[88px] w-[88px] items-center justify-center rounded-full bg-[#05944F] shadow-[0_14px_34px_rgba(5,148,79,0.28)]"
            >
              <svg
                viewBox="0 0 52 52"
                className="h-11 w-11"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M14 27.5L22.2 35.5L38.5 18"
                  stroke="#FFFFFF"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{
                    duration: 0.38,
                    delay: 0.16,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </svg>
            </motion.div>
          </div>

          <motion.h2
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 text-[28px] font-bold tracking-[-0.03em] text-[#000000]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            🛵 Order placed
          </motion.h2>

          {order.restaurant_name && (
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.32, ease: [0.22, 1, 0.36, 1] }}
              className="mt-1.5 text-[15px] font-medium text-[#545454]"
            >
              {order.restaurant_name}
            </motion.p>
          )}

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="mt-3 text-[34px] font-bold tracking-[-0.03em] text-[#000000] tabular-nums"
            style={{ fontFamily: "var(--font-display)" }}
          >
            ₹{order.total_inr}
          </motion.div>

          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 text-[14px] text-[#545454] tabular-nums"
          >
            Arriving in ~{order.eta_minutes} min · {order.delivery_address}
          </motion.p>

          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: 0.6 }}
            className="mt-7 text-[12px] font-medium text-[#545454]/70"
          >
            Tap anywhere to continue
          </motion.span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
