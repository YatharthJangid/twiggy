"use client";

import { useState } from "react";
import { Check, Ban, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import type { NormalizedToolPart } from "@/lib/tool-parts";

interface ToolTracePillProps {
  tool: NormalizedToolPart;
}

export function ToolTracePill({ tool }: ToolTracePillProps) {
  const [expanded, setExpanded] = useState(false);
  const running =
    tool.state === "input-streaming" || tool.state === "input-available";

  const tone = tool.isError
    ? "border-[#F59E0B]/40 bg-[#FFFBEB] text-[#B45309]"
    : "border-[#E7E5E4] bg-[#F3F0EA]/70 text-[#57534E] hover:border-[#D6D3D1] hover:text-[#1C1917]";

  return (
    <div className="my-1">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] leading-none tabular-nums transition-colors ${tone}`}
      >
        {running ? (
          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
        ) : tool.isError ? (
          <Ban className="h-3 w-3 shrink-0" />
        ) : (
          <Check className="h-3 w-3 shrink-0 text-[#15803D]" />
        )}
        <span className="font-medium">{tool.toolName}</span>
        <span className="opacity-50">·</span>
        <span className="truncate">{tool.summary}</span>
        {expanded ? (
          <ChevronDown className="h-3 w-3 shrink-0 opacity-60" />
        ) : (
          <ChevronRight className="h-3 w-3 shrink-0 opacity-60" />
        )}
      </button>

      {expanded && (
        <div className="mt-1.5 max-w-full overflow-x-auto rounded-lg border border-[#E7E5E4] bg-[#FFFFFF] p-3 font-mono text-[11px] leading-relaxed text-[#57534E]">
          {tool.isError && tool.errorMessage && (
            <div className="mb-2 rounded bg-[#FFFBEB] px-2 py-1 text-[#B45309]">
              {tool.errorCode ? `${tool.errorCode}: ` : ""}
              {tool.errorMessage}
            </div>
          )}
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[#57534E]/80">
            Input
          </div>
          <pre className="whitespace-pre-wrap break-all text-[#1C1917]">
            {JSON.stringify(tool.input ?? {}, null, 2)}
          </pre>
          <div className="mb-1 mt-2.5 text-[10px] font-semibold uppercase tracking-wider text-[#57534E]/80">
            Output
          </div>
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap break-all text-[#1C1917]">
            {JSON.stringify(tool.output ?? {}, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
