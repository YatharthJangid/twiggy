"use client";

import { useState } from "react";
import Link from "next/link";
import { X, Copy, Check, Users, ArrowRight } from "lucide-react";
import { useApp } from "@/lib/store";

export function GroupShareModal() {
  const { groupShare, setGroupShare } = useApp();
  const [copied, setCopied] = useState(false);

  if (!groupShare) return null;

  const origin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const shareUrl = `${origin}${groupShare.share_path}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/35 px-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F6F6F6] text-[#000000]">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2
                className="text-[18px] font-bold tracking-[-0.02em] text-[#000000]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Group order ready
              </h2>
              <p className="text-[12.5px] text-[#545454]">
                {groupShare.group.restaurant.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGroupShare(null)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#545454] hover:bg-[#F6F6F6] hover:text-[#000000]"
            aria-label="Close share sheet"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-4 text-[13.5px] leading-relaxed text-[#545454]">
          Share this link with friends — they can add dishes with just their name, no sign-up required.
        </p>

        <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-[#F6F6F6] px-3.5 py-2.5">
          <span className="truncate text-[13px] font-medium text-[#000000]">
            {shareUrl}
          </span>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFFFFF] px-3 py-1.5 text-[12px] font-semibold text-[#000000] hover:bg-[#EEEEEE]"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#05944F]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <Link
          href={groupShare.share_path}
          onClick={() => setGroupShare(null)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#000000] py-3 text-[14px] font-semibold text-[#FFFFFF] transition-colors hover:bg-[#1F1F1F]"
        >
          Open Group Room
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
