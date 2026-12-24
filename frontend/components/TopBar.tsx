"use client";

import {
  ShieldCheck,
  Volume2,
  VolumeX,
  SquarePen,
  User,
} from "lucide-react";
import type { UserProfile } from "@/lib/api";
import { buildShieldChipLabel } from "@/lib/constants";

interface TopBarProps {
  profile: UserProfile | null;
  ttsEnabled: boolean;
  onToggleTTS: () => void;
  onNewChat: () => void;
  onOpenProfile: () => void;
}

export function TopBar({
  profile,
  ttsEnabled,
  onToggleTTS,
  onNewChat,
  onOpenProfile,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-[#E7E5E4] bg-[#FFFFFF] px-4 lg:px-6">
      {/* Wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <span
          className="text-[19px] font-bold tracking-[-0.03em] text-[#1C1917]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Twiggy
        </span>
        <span className="rounded bg-[#F3F0EA] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E85D04]">
          Genie
        </span>
      </div>

      {/* Center: City + Dietary Guardrail Shield Chip */}
      {profile ? (
        <button
          type="button"
          onClick={onOpenProfile}
          className="mx-3 flex max-w-[440px] items-center gap-1.5 truncate rounded-full border border-[#E7E5E4] bg-[#FAF8F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#D6D3D1] hover:bg-[#F3F0EA]"
          title="Edit city, diet, allergens, or budget"
        >
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#15803D]" />
          <span className="truncate font-mono tabular-nums">
            {buildShieldChipLabel(profile)}
          </span>
        </button>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleTTS}
          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
            ttsEnabled
              ? "border-[#E85D04] bg-[#FFF7ED] text-[#E85D04]"
              : "border-transparent text-[#57534E] hover:bg-[#F3F0EA] hover:text-[#1C1917]"
          }`}
          title={ttsEnabled ? "Voice Auto-Speak: ON" : "Voice Auto-Speak: OFF"}
          aria-label="Toggle voice auto-speak"
          aria-pressed={ttsEnabled}
        >
          {ttsEnabled ? (
            <Volume2 className="h-4 w-4" />
          ) : (
            <VolumeX className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onNewChat}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-transparent px-2 text-xs font-medium text-[#57534E] transition-colors hover:bg-[#F3F0EA] hover:text-[#1C1917]"
          title="New Chat"
        >
          <SquarePen className="h-4 w-4" />
          <span className="hidden sm:inline">New</span>
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7E5E4] bg-[#F3F0EA] text-[#1C1917] transition-colors hover:border-[#D6D3D1]"
          title="Profile & demo switcher"
          aria-label="Open profile"
        >
          <User className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
