import type { DietType } from "@/lib/api";

export const DATASET_CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export const CANONICAL_ALLERGENS = [
  { key: "dairy", label: "Dairy" },
  { key: "gluten", label: "Gluten" },
  { key: "soy", label: "Soy" },
  { key: "peanut", label: "Peanut" },
  { key: "tree_nut", label: "Tree Nut" },
  { key: "egg", label: "Egg" },
  { key: "shellfish", label: "Shellfish" },
] as const;

export const DIET_OPTIONS: Array<{ value: DietType; label: string }> = [
  { value: "veg", label: "Veg" },
  { value: "jain", label: "Jain" },
  { value: "eggetarian", label: "Eggetarian" },
  { value: "nonveg", label: "Non-Veg" },
];

export interface DemoProfile {
  label: string;
  city: string;
  diet: DietType;
  allergens: string[];
  budget?: number;
}

export const DEMO_PROFILES: DemoProfile[] = [
  {
    label: "Bengaluru · Veg · No Peanut",
    city: "Bengaluru",
    diet: "veg",
    allergens: ["peanut"],
  },
  {
    label: "Mumbai · Jain · ₹500",
    city: "Mumbai",
    diet: "jain",
    allergens: [],
    budget: 500,
  },
  {
    label: "Chennai · Non-Veg · No Shellfish",
    city: "Chennai",
    diet: "nonveg",
    allergens: ["shellfish"],
  },
  {
    label: "Pune · Veg · Office Order",
    city: "Pune",
    diet: "veg",
    allergens: [],
    budget: 400,
  },
];

export function formatDietLabel(diet: string): string {
  switch (diet) {
    case "jain":
      return "Jain";
    case "eggetarian":
      return "Egg";
    case "nonveg":
      return "Non-Veg";
    default:
      return "Veg";
  }
}

export function formatAllergenLabel(key: string): string {
  return (
    CANONICAL_ALLERGENS.find((a) => a.key === key)?.label ||
    key.replace(/_/g, " ")
  );
}

export function buildShieldChipLabel(profile: {
  city: string;
  diet: string;
  allergens: string[];
  default_budget: number;
}): string {
  const parts = [profile.city, formatDietLabel(profile.diet)];
  if (profile.allergens.length > 0) {
    parts.push(
      `No ${profile.allergens.map((a) => formatAllergenLabel(a)).join(", ")}`
    );
  }
  if (profile.default_budget > 0) {
    parts.push(`₹${profile.default_budget}`);
  }
  return parts.join(" · ");
}
