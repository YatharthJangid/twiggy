"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function cleanCopy(input: string): string {
  return input
    .replace(/\s*\*\(?\s*ID:\s*[RD]\d+\s*\)?\*/gi, "")
    .replace(/\s*\(\s*ID:\s*[RD]\d+\s*\)/gi, "")
    .replace(/\s*\(\s*[RD]\d{3,4}\s*\)/g, "")
    .replace(/\bsafe_for_user\s*:\s*(true|false)\b/gi, "");
}

export function MarkdownText({ text }: { text: string }) {
  const cleaned = cleanCopy(text);

  return (
    <div className="space-y-1.5 text-[15px] leading-[1.6] text-[#000000]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="my-1">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-[#000000]">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-[#545454]">{children}</em>
          ),
          ul: ({ children }) => (
            <ul className="my-1.5 list-disc space-y-1 pl-5 marker:text-[#9CA3AF]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-1.5 list-decimal space-y-1 pl-5 marker:text-[#545454]">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          h1: ({ children }) => (
            <h3
              className="mt-3 mb-1 text-[16px] font-bold tracking-[-0.015em] text-[#000000]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h3
              className="mt-3 mb-1 text-[15px] font-bold tracking-[-0.015em] text-[#000000]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {children}
            </h3>
          ),
          h3: ({ children }) => (
            <h4
              className="mt-2.5 mb-1 text-[14.5px] font-bold text-[#000000]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {children}
            </h4>
          ),
          code: ({ children }) => (
            <code className="rounded-md bg-[#F3F3F3] px-1.5 py-0.5 text-[13px] font-medium text-[#000000] tabular-nums">
              {children}
            </code>
          ),
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto rounded-xl border border-[#EEEEEE]">
              <table className="w-full border-collapse text-left text-[13px]">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-[#F6F6F6] text-[11.5px] font-semibold uppercase tracking-wide text-[#545454]">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-3 py-2">{children}</th>,
          td: ({ children }) => (
            <td className="border-t border-[#EEEEEE] px-3 py-2 tabular-nums">
              {children}
            </td>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-2 border-l-2 border-[#E2E2E2] pl-3 text-[#545454]">
              {children}
            </blockquote>
          ),
        }}
      >
        {cleaned}
      </ReactMarkdown>
    </div>
  );
}
