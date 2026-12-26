import { NextRequest, NextResponse } from "next/server";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  type UIMessage,
} from "ai";
import { createMCPClient } from "@ai-sdk/mcp";
import { getLanguageModel } from "@/lib/llm";
import { getProfile, listOrders, type Order, type UserProfile } from "@/lib/api";
import { buildGenieSystemPrompt } from "@/lib/genie-prompt";

export const maxDuration = 60;

const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:8080").replace(
  /\/+$/,
  ""
);

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ") || authHeader.slice(7).trim() === "") {
    return NextResponse.json(
      { error: "Missing Bearer token in Authorization header", code: "UNAUTHORIZED" },
      { status: 401 }
    );
  }
  const token = authHeader.slice(7).trim();

  let body: { messages?: UIMessage[] };
  try {
    body = (await req.json()) as { messages?: UIMessage[] };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return NextResponse.json(
      { error: "messages array is required", code: "INVALID_INPUT" },
      { status: 400 }
    );
  }

  // Fetch authoritative user profile + past orders for G2 preference memory.
  let profile: UserProfile;
  let pastOrders: Order[] = [];
  try {
    profile = await getProfile(token, BACKEND_URL);
  } catch (err) {
    const status =
      typeof err === "object" && err && "status" in err && (err as { status: number }).status === 401
        ? 401
        : 502;
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to load user profile from backend",
        code: status === 401 ? "UNAUTHORIZED" : "BACKEND_ERROR",
      },
      { status }
    );
  }

  try {
    const ordRes = await listOrders(token, BACKEND_URL);
    pastOrders = ordRes.orders || [];
  } catch {
    // Non-fatal: continue without G2 history if orders fetch fails.
    pastOrders = [];
  }

  let modelSelection: ReturnType<typeof getLanguageModel>;
  try {
    modelSelection = getLanguageModel();
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "LLM provider is not configured",
        code: "LLM_CONFIG_ERROR",
      },
      { status: 500 }
    );
  }

  let mcpClient: Awaited<ReturnType<typeof createMCPClient>> | null = null;
  let closed = false;
  const closeMCP = async () => {
    if (closed || !mcpClient) return;
    closed = true;
    try {
      await mcpClient.close();
    } catch {
      // ignore close errors during teardown
    }
  };

  try {
    mcpClient = await createMCPClient({
      transport: {
        type: "http",
        url: `${BACKEND_URL}/mcp`,
        headers: {
          Authorization: authHeader,
        },
      },
    });

    const tools = await mcpClient.tools();
    const modelMessages = await convertToModelMessages(messages, {
      tools,
      ignoreIncompleteToolCalls: true,
    });

    const result = streamText({
      model: modelSelection.model,
      system: buildGenieSystemPrompt(profile, pastOrders),
      messages: modelMessages,
      tools,
      maxRetries: 4,
      stopWhen: isStepCount(8),
      prepareStep: ({ stepNumber }) =>
        stepNumber >= 7 ? { toolChoice: "none" } : {},
      onError: async () => {
        await closeMCP();
      },
      onFinish: async () => {
        await closeMCP();
      },
    });

    const uiStream = result.toUIMessageStream({
      onFinish: async () => {
        await closeMCP();
      },
      onError: (err) => {
        void closeMCP();
        return err instanceof Error ? err.message : "Genie hit an unexpected error.";
      },
    });

    return createUIMessageStreamResponse({
      stream: uiStream,
      headers: {
        "X-Twiggy-LLM-Provider": modelSelection.config.provider,
        "X-Twiggy-LLM-Model": modelSelection.config.modelId,
      },
    });
  } catch (err) {
    await closeMCP();
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Failed to connect to Twiggy MCP server",
        code: "MCP_ERROR",
      },
      { status: 502 }
    );
  }
}
