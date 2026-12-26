"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";

function getTabIndex(pathname: string): number {
  if (pathname === "/") return 0;
  if (pathname.startsWith("/browse") || pathname.startsWith("/restaurant")) {
    return 1;
  }
  if (pathname.startsWith("/orders")) return 2;
  return -1;
}

export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const [nav, setNav] = useState<{ path: string; direction: number }>({
    path: pathname,
    direction: 1,
  });

  let direction = nav.direction;
  if (nav.path !== pathname) {
    const prevIdx = getTabIndex(nav.path);
    const nextIdx = getTabIndex(pathname);
    direction =
      prevIdx !== -1 && nextIdx !== -1 && nextIdx < prevIdx ? -1 : 1;
    setNav({ path: pathname, direction });
  }

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, x: direction * 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-1 flex-col"
    >
      {children}
    </motion.div>
  );
}
