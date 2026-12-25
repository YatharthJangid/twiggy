import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

export type LLMProviderName = "google" | "openrouter" | "openai" | "nvidia";

export interface LLMConfig {
  provider: LLMProviderName;
  modelId: string;
  apiKeyPresent: boolean;
  baseURL?: string;
}

export interface LLMSelection {
  model: LanguageModel;
  config: LLMConfig;
}

const DEFAULT_MODELS: Record<LLMProviderName, string> = {
  google: "gemini-2.5-flash",
  openrouter: "google/gemini-2.5-flash",
  openai: "gpt-4o-mini",
  nvidia: "nvidia/nemotron-3.5-lightning-30b-a3b",
};

function resolveProvider(): LLMProviderName {
  const raw = (process.env.LLM_PROVIDER || "google").trim().toLowerCase();
  if (
    raw === "openrouter" ||
    raw === "openai" ||
    raw === "google" ||
    raw === "nvidia"
  ) {
    return raw;
  }
  throw new Error(
    `Unsupported LLM_PROVIDER "${raw}". Expected one of: google, openrouter, openai, nvidia.`
  );
}

/**
 * Returns provider/model metadata without throwing on missing API keys,
 * useful for health diagnostics and eval harness logging.
 */
export function getLLMConfig(): LLMConfig {
  const provider = resolveProvider();
  const modelId = (process.env.LLM_MODEL || DEFAULT_MODELS[provider]).trim();

  if (provider === "google") {
    return {
      provider,
      modelId,
      apiKeyPresent: Boolean(
        process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY
      ),
    };
  }
  if (provider === "openrouter") {
    return {
      provider,
      modelId,
      apiKeyPresent: Boolean(process.env.OPENROUTER_API_KEY),
      baseURL: "https://openrouter.ai/api/v1",
    };
  }
  if (provider === "nvidia") {
    return {
      provider,
      modelId,
      apiKeyPresent: Boolean(process.env.NVIDIA_API_KEY),
      baseURL: "https://integrate.api.nvidia.com/v1",
    };
  }
  return {
    provider,
    modelId,
    apiKeyPresent: Boolean(process.env.OPENAI_API_KEY),
  };
}

/**
 * Shared model factory used by both Genie (/api/chat) and the eval harness (evals/run_evals.ts).
 */
export function getLanguageModel(overrides?: {
  provider?: LLMProviderName;
  modelId?: string;
}): LLMSelection {
  const provider = overrides?.provider ?? resolveProvider();
  const modelId = (
    overrides?.modelId ||
    process.env.LLM_MODEL ||
    DEFAULT_MODELS[provider]
  ).trim();

  if (provider === "google") {
    const apiKey =
      process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "Missing GOOGLE_GENERATIVE_AI_API_KEY (or GEMINI_API_KEY) for LLM_PROVIDER=google."
      );
    }
    const google = createGoogleGenerativeAI({ apiKey });
    return {
      model: google(modelId),
      config: { provider, modelId, apiKeyPresent: true },
    };
  }

  if (provider === "openrouter") {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error(
        "Missing OPENROUTER_API_KEY for LLM_PROVIDER=openrouter."
      );
    }
    const openrouter = createOpenAI({
      apiKey,
      baseURL: "https://openrouter.ai/api/v1",
      headers: {
        "HTTP-Referer": "http://localhost:3000",
        "X-Title": "Twiggy Genie",
      },
    });
    return {
      model: openrouter.chat(modelId),
      config: {
        provider,
        modelId,
        apiKeyPresent: true,
        baseURL: "https://openrouter.ai/api/v1",
      },
    };
  }

  if (provider === "nvidia") {
    const apiKey = process.env.NVIDIA_API_KEY;
    if (!apiKey) {
      throw new Error("Missing NVIDIA_API_KEY for LLM_PROVIDER=nvidia.");
    }
    const baseURL = (
      process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1"
    ).replace(/\/+$/, "");
    const nvidia = createOpenAI({
      apiKey,
      baseURL,
    });
    return {
      model: nvidia.chat(modelId),
      config: {
        provider,
        modelId,
        apiKeyPresent: true,
        baseURL,
      },
    };
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY for LLM_PROVIDER=openai.");
  }
  const openai = createOpenAI({ apiKey });
  return {
    model: openai.chat(modelId),
    config: { provider, modelId, apiKeyPresent: true },
  };
}
