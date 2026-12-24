"use client";

import React from "react";

function renderInline(line: string, keyPrefix: string): React.ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-[#1C1917]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-[#F3F0EA] px-1 py-0.5 font-mono text-[12px] text-[#1C1917] tabular-nums"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export function MarkdownText({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (idx: number) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${idx}`}
        className="my-1.5 list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-[#1C1917]"
      >
        {listItems.map((item, i) => (
          <li key={i}>{renderInline(item, `li-${idx}-${i}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (/^[-*•]\s+/.test(trimmed)) {
      listItems.push(trimmed.replace(/^[-*•]\s+/, ""));
      return;
    }
    flushList(idx);
    if (trimmed === "") {
      return;
    }
    if (/^#{1,3}\s+/.test(trimmed)) {
      blocks.push(
        <div
          key={`h-${idx}`}
          className="mt-2.5 mb-1 text-[14px] font-bold text-[#1C1917]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {renderInline(trimmed.replace(/^#{1,3}\s+/, ""), `h-${idx}`)}
        </div>
      );
      return;
    }
    blocks.push(
      <p key={`p-${idx}`} className="my-1 text-[14px] leading-relaxed text-[#1C1917]">
        {renderInline(trimmed, `p-${idx}`)}
      </p>
    );
  });
  flushList(lines.length);

  return <div className="space-y-0.5">{blocks}</div>;
}
