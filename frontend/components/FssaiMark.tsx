"use client";

interface FssaiMarkProps {
  vegType: "veg" | "egg" | "nonveg";
  size?: "sm" | "md";
}

/**
 * Authentic Indian FSSAI dietary mark:
 * - Veg: #05944F square outline with filled circle
 * - Egg: #B45309 square outline with filled circle
 * - Non-Veg: #E11900 square outline with filled triangle
 */
export function FssaiMark({ vegType, size = "sm" }: FssaiMarkProps) {
  const dim = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  const dot = size === "sm" ? "h-1.5 w-1.5" : "h-2 w-2";

  if (vegType === "veg") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#05944F] ${dim}`}
        aria-label="Vegetarian"
        title="Vegetarian"
      >
        <span className={`rounded-full bg-[#05944F] ${dot}`} />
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
      className={`inline-flex shrink-0 items-center justify-center rounded-[2px] border-[1.5px] border-[#E11900] ${dim}`}
      aria-label="Non-Vegetarian"
      title="Non-Vegetarian"
    >
      <span
        className="h-0 w-0 border-x-[3.5px] border-b-[6px] border-x-transparent border-b-[#E11900]"
        aria-hidden="true"
      />
    </span>
  );
}

export function JainPill() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-[#E6F5EC] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#05944F]">
      Jain
    </span>
  );
}
