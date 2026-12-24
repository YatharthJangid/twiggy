import { NextRequest, NextResponse } from "next/server";

interface CityCoords {
  lat: number;
  lng: number;
}

const CITY_COORDS: Record<string, CityCoords> = {
  Bengaluru: { lat: 12.9716, lng: 77.5946 },
  Mumbai: { lat: 19.076, lng: 72.8777 },
  Delhi: { lat: 28.6139, lng: 77.209 },
  Hyderabad: { lat: 17.385, lng: 78.4867 },
  Chennai: { lat: 13.0827, lng: 80.2707 },
  Pune: { lat: 18.5204, lng: 73.8567 },
};

interface WeatherEntry {
  tempC: number;
  weatherCode: number;
  condition: "rainy" | "hot" | "cool" | "pleasant";
  label: string;
  cachedAt: number;
  offline: boolean;
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const weatherCache = new Map<string, WeatherEntry>();

function classifyWeather(tempC: number, code: number): Pick<WeatherEntry, "condition" | "label"> {
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    return { condition: "rainy", label: `Rainy · ${Math.round(tempC)}°C` };
  }
  if (tempC >= 32) {
    return { condition: "hot", label: `Warm · ${Math.round(tempC)}°C` };
  }
  if (tempC <= 20) {
    return { condition: "cool", label: `Cool · ${Math.round(tempC)}°C` };
  }
  return { condition: "pleasant", label: `${Math.round(tempC)}°C` };
}

async function fetchWeather(city: string): Promise<WeatherEntry> {
  const existing = weatherCache.get(city);
  if (existing && Date.now() - existing.cachedAt < CACHE_TTL_MS) {
    return existing;
  }

  const coords = CITY_COORDS[city] ?? CITY_COORDS.Bengaluru;
  const fallback: WeatherEntry = {
    tempC: 26,
    weatherCode: 1,
    condition: "pleasant",
    label: "Pleasant",
    cachedAt: Date.now(),
    offline: true,
  };

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lng}&current=temperature_2m,weather_code&timezone=Asia%2FKolkata`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 900 },
    });
    if (!res.ok) {
      weatherCache.set(city, fallback);
      return fallback;
    }
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const tempC = data.current?.temperature_2m ?? 26;
    const weatherCode = data.current?.weather_code ?? 1;
    const { condition, label } = classifyWeather(tempC, weatherCode);
    const entry: WeatherEntry = {
      tempC,
      weatherCode,
      condition,
      label,
      cachedAt: Date.now(),
      offline: false,
    };
    weatherCache.set(city, entry);
    return entry;
  } catch {
    weatherCache.set(city, fallback);
    return fallback;
  }
}

function getISTMealWindow(date: Date = new Date()): {
  hourIST: number;
  window: "breakfast" | "lunch" | "evening" | "dinner" | "late_night";
} {
  const istHour = Number(
    new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Kolkata",
    }).format(date)
  );
  if (istHour >= 5 && istHour < 11) return { hourIST: istHour, window: "breakfast" };
  if (istHour >= 11 && istHour < 16) return { hourIST: istHour, window: "lunch" };
  if (istHour >= 16 && istHour < 19) return { hourIST: istHour, window: "evening" };
  if (istHour >= 19 && istHour < 23) return { hourIST: istHour, window: "dinner" };
  return { hourIST: istHour, window: "late_night" };
}

function resolveCityName(raw: string | null): string {
  if (!raw) return "Bengaluru";
  const match = Object.keys(CITY_COORDS).find(
    (c) => c.toLowerCase() === raw.trim().toLowerCase()
  );
  return match ?? "Bengaluru";
}

function normalizeDiet(raw: string | null): "jain" | "veg" | "eggetarian" | "nonveg" {
  const s = (raw || "veg").trim().toLowerCase().replace(/[-_\s]/g, "");
  if (s === "jain") return "jain";
  if (s === "egg" || s === "eggetarian") return "eggetarian";
  if (s === "nonveg" || s === "nonvegetarian") return "nonveg";
  return "veg";
}

export interface SuggestionPill {
  id: string;
  label: string;
  prompt: string;
  language: "en" | "hinglish";
}

function buildSuggestions(
  diet: "jain" | "veg" | "eggetarian" | "nonveg",
  window: ReturnType<typeof getISTMealWindow>["window"],
  condition: WeatherEntry["condition"]
): SuggestionPill[] {
  const isJain = diet === "jain";
  const isVeg = diet === "veg" || isJain;
  const dietLabel = isJain ? "Jain" : isVeg ? "veg" : diet === "eggetarian" ? "eggetarian" : "";

  const weatherPill: SuggestionPill =
    condition === "rainy"
      ? {
          id: "weather",
          label: isJain ? "Warm Jain khichdi" : isVeg ? "Hot spicy street food" : "Rainy-day spicy bowl",
          prompt: isJain
            ? "Warm light Jain comfort food under 350"
            : isVeg
              ? "Something hot and spicy vegetarian under 300 for rainy weather"
              : "Something hot and spicy under 350 for rainy weather",
          language: "en",
        }
      : condition === "hot"
        ? {
            id: "weather",
            label: isJain ? "Light Jain salad" : "Light cool bowl",
            prompt: isJain
              ? "A light Jain meal under 300, low spice"
              : `A light healthy ${dietLabel ? dietLabel + " " : ""}meal under 300, low spice`,
            language: "en",
          }
        : condition === "cool"
          ? {
              id: "weather",
              label: isJain ? "Comfort Jain meal" : "Warm North Indian",
              prompt: isJain
                ? "Warm comfort Jain dinner under 350"
                : `Warm ${dietLabel ? dietLabel + " " : ""}North Indian comfort food under 350`,
              language: "en",
            }
          : {
              id: "weather",
              label: isJain ? "Quick Jain meal" : "Fast under 30 min",
              prompt: isJain
                ? "Quick Jain food arriving in under 30 minutes"
                : `Something tasty ${dietLabel ? dietLabel + " " : ""}under 300 arriving in 30 minutes`,
              language: "en",
            };

  const mealPill: SuggestionPill = (() => {
    if (window === "breakfast") {
      return {
        id: "meal",
        label: isJain ? "Jain South Indian" : "South Indian tiffin",
        prompt: isJain
          ? "Light Jain South Indian breakfast under 250"
          : "South Indian breakfast under 250, arriving fast",
        language: "en",
      };
    }
    if (window === "lunch") {
      return {
        id: "meal",
        label: isJain ? "Light Jain lunch" : isVeg ? "Veg thali lunch" : "Biryani for lunch",
        prompt: isJain
          ? "Get me a light Jain lunch under 350"
          : isVeg
            ? "A filling vegetarian lunch under 350"
            : "High-rated chicken biryani for lunch under 400",
        language: "en",
      };
    }
    if (window === "evening") {
      return {
        id: "meal",
        label: isJain ? "Jain evening snack" : "Chaat under ₹200",
        prompt: isJain
          ? "Jain snack under 250"
          : `Crispy ${dietLabel ? dietLabel + " " : ""}street food snack under 200`,
        language: "en",
      };
    }
    if (window === "late_night") {
      return {
        id: "meal",
        label: isJain ? "Late-night Jain" : "Late-night bite",
        prompt: isJain
          ? "Open Jain food options right now under 350"
          : `Late-night ${dietLabel ? dietLabel + " " : ""}open restaurant under 350`,
        language: "en",
      };
    }
    return {
      id: "meal",
      label: isJain ? "Jain dinner" : isVeg ? "Veg dinner ₹350" : "Dinner biryani",
      prompt: isJain
        ? "A Jain dinner under 350"
        : isVeg
          ? "A vegetarian dinner under 350 with good rating"
          : "A top-rated biryani dinner under 400",
      language: "en",
    };
  })();

  const dessertOrExplorePill: SuggestionPill = {
    id: "sweet",
    label: isJain ? "Sweet treat ₹200" : "Dessert under ₹200",
    prompt: isJain
      ? "A Jain-friendly dessert under 200"
      : "A sweet dessert under 200",
    language: "en",
  };

  const hinglishPill: SuggestionPill = {
    id: "hinglish",
    label: isJain ? "Kuch halka Jain" : "Kuch teekha lao",
    prompt: isJain
      ? "Kuch halka aur tasty Jain khana suggest karo 300 ke andar"
      : isVeg
        ? "Yaar kuch teekha veg khana suggest karo 300 ke andar jo jaldi aa jaye"
        : "Yaar kuch mast teekha khana suggest karo 350 ke andar jo jaldi aa jaye",
    language: "hinglish",
  };

  return [weatherPill, mealPill, dessertOrExplorePill, hinglishPill];
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const city = resolveCityName(searchParams.get("city"));
  const diet = normalizeDiet(searchParams.get("diet"));

  const [weather, meal] = await Promise.all([
    fetchWeather(city),
    Promise.resolve(getISTMealWindow()),
  ]);

  const suggestions = buildSuggestions(diet, meal.window, weather.condition);

  return NextResponse.json({
    city,
    diet,
    meal_window: meal.window,
    weather: {
      condition: weather.condition,
      label: weather.label,
      temp_c: weather.tempC,
      offline: weather.offline,
    },
    suggestions,
  });
}
