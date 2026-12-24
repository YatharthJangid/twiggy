"use client";

interface FssaiMarkProps {
  vegType: "veg" | "egg" | "nonveg";
  size?: "sm" | "md";
}

/**
 * Authentic Indian FSSAI dietary mark:
 * - Veg: #15803D square outline with circle dot
 * - Egg: #B45309 square outline with circle dot
 * - Non-Veg: #B91C1C square outline with filled triangle
 */
export function FssaiMark({ vegType, size = "sm" }: FssaiMarkProps) {
  const dim = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const dot = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";

  if (vegType === "veg") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#15803D] ${dim}`}
        aria-label="Vegetarian"
        title="Vegetarian"
      >
        <span className={`rounded-full bg-[#15803D] ${dot}`} />
      </span>
    );
  }

  if (vegType === "egg") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#B45309] ${dim}`}
        aria-label="Contains Egg"
        title="Contains Egg"
      >
        <span className={`rounded-full bg-[#B45309] ${dot}`} />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#B91C1C] ${dim}`}
      aria-label="Non-Vegetarian"
      title="Non-Vegetarian"
    >
      <span
        className="h-0 w-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-[#B91C1C]"
        aria-hidden="true"
      />
    </span>
  );
}

export function JainPill() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#047857]">
      Jain
    </span>
  );
}
