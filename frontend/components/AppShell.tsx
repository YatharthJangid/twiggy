"use client";

import React, { Suspense } from "react";
import { TopBar } from "@/components/TopBar";
import { AuthModal } from "@/components/AuthModal";
import { ProfileDrawer } from "@/components/ProfileDrawer";
import { ConnectMcpModal } from "@/components/ConnectMcpModal";
import { GroupShareModal } from "@/components/GroupShareModal";
import { OrderSuccessOverlay } from "@/components/OrderSuccessOverlay";
import { PageTransition } from "@/components/PageTransition";
import { useApp } from "@/lib/store";

export function AppShell({
  children,
  requireAuth = true,
}: {
  children: React.ReactNode;
  requireAuth?: boolean;
}) {
  const {
    booting,
    token,
    profile,
    profileOpen,
    setProfileOpen,
    onAuthenticated,
    onProfileUpdated,
    onLogout,
    orderSuccess,
    dismissOrderSuccess,
    ttsEnabled,
  } = useApp();

  if (requireAuth && booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FFFFFF]">
        <span className="text-[13px] font-medium text-[#545454]">
          Loading Twiggy…
        </span>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FFFFFF]">
      <Suspense fallback={<div className="h-14 w-full border-b border-[#EEEEEE] bg-[#FFFFFF]" />}>
        <TopBar />
      </Suspense>

      {requireAuth && (!token || !profile) ? (
        <AuthModal onAuthenticated={onAuthenticated} />
      ) : (
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center py-20 text-[13px] text-[#545454]">
              Loading…
            </div>
          }
        >
          <PageTransition>{children}</PageTransition>
        </Suspense>
      )}

      {token && profile && (
        <ProfileDrawer
          open={profileOpen}
          token={token}
          profile={profile}
          onClose={() => setProfileOpen(false)}
          onProfileUpdated={onProfileUpdated}
          onSwitchSession={onAuthenticated}
          onLogout={onLogout}
        />
      )}
      <ConnectMcpModal />
      <GroupShareModal />
      <OrderSuccessOverlay
        order={orderSuccess}
        playSound={ttsEnabled}
        onDismiss={dismissOrderSuccess}
      />
    </div>
  );
}
