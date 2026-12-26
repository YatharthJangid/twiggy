"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  MapPin,
  ChevronDown,
  Volume2,
  VolumeX,
  SquarePen,
  Plug,
  User,
} from "lucide-react";
import { buildShieldChipLabel } from "@/lib/constants";
import { useApp } from "@/lib/store";

const NAV_TABS = [
  { href: "/", label: "Genie" },
  { href: "/browse", label: "Browse" },
  { href: "/orders", label: "Orders" },
] as const;

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    profile,
    ttsEnabled,
    toggleTTS,
    triggerNewChat,
    setProfileOpen,
    setMcpOpen,
  } = useApp();

  const handleNewChat = () => {
    triggerNewChat();
    if (pathname !== "/") {
      router.push("/");
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between border-b border-[#EEEEEE] bg-[#FFFFFF] px-4 lg:px-6">
      {/* Left: Clean bold Twiggy wordmark ONLY + sliding Uber-style nav tabs */}
      <div className="flex shrink-0 items-center gap-5">
        <Link
          href="/"
          className="text-[20px] font-extrabold tracking-[-0.035em] text-[#000000]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Twiggy
        </Link>

        <nav className="hidden items-center gap-1 rounded-full bg-[#F6F6F6] p-1 md:flex">
          {NAV_TABS.map((tab) => {
            const active =
              tab.href === "/"
                ? pathname === "/"
                : pathname.startsWith(tab.href) ||
                  (tab.href === "/browse" && pathname.startsWith("/restaurant/"));
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative rounded-full px-3.5 py-1 text-[13px] font-semibold transition-colors ${
                  active ? "text-[#000000]" : "text-[#545454] hover:text-[#000000]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="nav-indicator"
                    transition={{ type: "spring", stiffness: 500, damping: 38 }}
                    className="absolute inset-0 rounded-full bg-[#FFFFFF] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Center: Clean location & diet pill */}
      {profile ? (
        <button
          type="button"
          onClick={() => setProfileOpen(true)}
          className="mx-3 flex max-w-[380px] items-center gap-1.5 truncate rounded-full bg-[#F6F6F6] px-3.5 py-1.5 text-[13px] font-medium text-[#000000] transition-colors hover:bg-[#EEEEEE]"
          title="Edit city, diet, allergens, or budget"
        >
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#000000]" />
          <span className="truncate">{buildShieldChipLabel(profile)}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#545454]" />
        </button>
      ) : (
        <div className="flex-1" />
      )}

      {/* Right actions */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={handleNewChat}
          className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-[#545454] transition-colors hover:bg-[#F6F6F6] hover:text-[#000000]"
          title="New chat"
          aria-label="New chat"
        >
          <SquarePen className="h-4 w-4" />
          <span className="hidden xl:inline">New</span>
        </button>

        <button
          type="button"
          onClick={() => setMcpOpen(true)}
          className="flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-[#545454] transition-colors hover:bg-[#F6F6F6] hover:text-[#000000]"
          title="Connect MCP client"
          aria-label="Connect MCP"
        >
          <Plug className="h-4 w-4" />
          <span className="hidden lg:inline">MCP</span>
        </button>

        <button
          type="button"
          onClick={toggleTTS}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            ttsEnabled
              ? "bg-[#000000] text-[#FFFFFF]"
              : "text-[#545454] hover:bg-[#F6F6F6] hover:text-[#000000]"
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

        {profile && (
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="ml-0.5 flex h-9 items-center gap-1.5 rounded-full bg-[#F6F6F6] px-3 text-[13px] font-medium text-[#000000] transition-colors hover:bg-[#EEEEEE]"
            title="Account & demo profiles"
            aria-label="Open profile"
          >
            <User className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Account</span>
          </button>
        )}
      </div>
    </header>
  );
}
