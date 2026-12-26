"use client";

import { useState } from "react";
import { X, Copy, Check, Eye, EyeOff, RefreshCw } from "lucide-react";
import { DEFAULT_BACKEND_URL, mintEvalToken } from "@/lib/api";
import { useApp } from "@/lib/store";

type ClientTab = "inspector" | "cursor" | "claude";

export function ConnectMcpModal() {
  const { mcpOpen, setMcpOpen, token, profile, onAuthenticated } = useApp();
  const [tab, setTab] = useState<ClientTab>("inspector");
  const [showToken, setShowToken] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [minting, setMinting] = useState(false);

  if (!mcpOpen) return null;

  const mcpUrl = `${DEFAULT_BACKEND_URL.replace(/\/+$/, "")}/mcp`;
  const activeToken = token || "<YOUR_BEARER_TOKEN>";
  const maskedToken = token
    ? `${token.slice(0, 14)}••••••••••••••••••••${token.slice(-8)}`
    : "Not signed in";

  const copy = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleMintFresh = async () => {
    setMinting(true);
    try {
      const auth = await mintEvalToken({
        city: profile?.city || "Bengaluru",
        diet: profile?.diet || "veg",
        allergens: profile?.allergens || [],
        ...(profile?.default_budget ? { budget: profile.default_budget } : {}),
      });
      onAuthenticated(auth);
      setShowToken(true);
    } finally {
      setMinting(false);
    }
  };

  const snippets: Record<ClientTab, string> = {
    inspector: `Transport: Streamable HTTP\nURL:       ${mcpUrl}\nHeader:    Authorization: Bearer ${activeToken}`,
    cursor: JSON.stringify(
      {
        mcpServers: {
          "twiggy-genie": {
            url: mcpUrl,
            headers: {
              Authorization: `Bearer ${activeToken}`,
            },
          },
        },
      },
      null,
      2
    ),
    claude: JSON.stringify(
      {
        mcpServers: {
          "twiggy-genie": {
            command: "npx",
            args: [
              "-y",
              "mcp-remote",
              mcpUrl,
              "--header",
              `Authorization: Bearer ${activeToken}`,
            ],
          },
        },
      },
      null,
      2
    ),
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/35 px-4">
      <div className="w-full max-w-[560px] rounded-2xl border border-[#EEEEEE] bg-[#FFFFFF] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              className="text-[20px] font-bold tracking-[-0.025em] text-[#000000]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Connect MCP Client
            </h2>
            <p className="mt-1 text-[13px] text-[#545454]">
              Use your active Twiggy session inside MCP Inspector, Cursor, or Claude Desktop.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMcpOpen(false)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#545454] hover:bg-[#F6F6F6] hover:text-[#000000]"
            aria-label="Close Connect MCP modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Endpoint & Token */}
        <div className="mt-5 space-y-3">
          <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#545454]">
              Streamable HTTP Endpoint
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F6F6] px-3.5 py-2.5">
              <code className="truncate font-mono text-[12px] text-[#000000]">
                {mcpUrl}
              </code>
              <button
                type="button"
                onClick={() => void copy("url", mcpUrl)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#000000] hover:bg-[#EEEEEE]"
              >
                {copied === "url" ? <Check className="h-3 w-3 text-[#05944F]" /> : <Copy className="h-3 w-3" />}
                {copied === "url" ? "Copied" : "Copy"}
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#545454]">
                Active Bearer Token
              </span>
              <button
                type="button"
                disabled={minting}
                onClick={() => void handleMintFresh()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#000000] hover:underline disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${minting ? "animate-spin" : ""}`} />
                Mint Fresh Eval Token
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F6F6F6] px-3.5 py-2.5">
              <code className="truncate font-mono text-[12px] text-[#000000]">
                {showToken ? activeToken : maskedToken}
              </code>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FFFFFF] text-[#545454] hover:text-[#000000]"
                  aria-label={showToken ? "Hide token" : "Reveal token"}
                >
                  {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void copy("token", activeToken)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#000000] hover:bg-[#EEEEEE]"
                >
                  {copied === "token" ? <Check className="h-3 w-3 text-[#05944F]" /> : <Copy className="h-3 w-3" />}
                  {copied === "token" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Client config tabs */}
        <div className="mt-5 flex rounded-full bg-[#F3F3F3] p-1">
          {(
            [
              { id: "inspector", label: "MCP Inspector" },
              { id: "cursor", label: "Cursor" },
              { id: "claude", label: "Claude Desktop" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex-1 rounded-full py-1.5 text-[12px] font-semibold transition-colors ${
                tab === t.id
                  ? "bg-[#FFFFFF] text-[#000000]"
                  : "text-[#545454] hover:text-[#000000]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative mt-3">
          <pre className="max-h-52 overflow-auto rounded-xl bg-[#F6F6F6] p-4 font-mono text-[11.5px] leading-relaxed text-[#000000]">
            {snippets[tab]}
          </pre>
          <button
            type="button"
            onClick={() => void copy("snippet", snippets[tab])}
            className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#000000] shadow-xs hover:bg-[#EEEEEE]"
          >
            {copied === "snippet" ? <Check className="h-3 w-3 text-[#05944F]" /> : <Copy className="h-3 w-3" />}
            {copied === "snippet" ? "Copied" : "Copy config"}
          </button>
        </div>
      </div>
    </div>
  );
}
