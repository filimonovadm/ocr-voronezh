import { useMemo } from "react";
import { cn } from "@/lib/utils";

type Block =
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "paragraph"; text: string };

function parseLegalMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
    paragraph = [];
  };

  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({ kind: "list", items: listItems });
    listItems = [];
  };

  for (const rawLine of source.split("\n")) {
    const line = rawLine.trim();

    if (line === "") {
      flushParagraph();
      flushList();
      continue;
    }
    if (line.startsWith("# ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "h1", text: line.slice(2).trim() });
      continue;
    }
    if (line.startsWith("## ")) {
      flushParagraph();
      flushList();
      blocks.push({ kind: "h2", text: line.slice(3).trim() });
      continue;
    }
    if (line.startsWith("- ")) {
      flushParagraph();
      listItems.push(line.slice(2).trim());
      continue;
    }
    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

interface Props {
  content: string;
  className?: string;
}

export function LegalMarkdown({ content, className }: Props) {
  const blocks = useMemo(() => parseLegalMarkdown(content), [content]);

  return (
    <div className={cn("max-w-[68ch] break-words [overflow-wrap:anywhere]", className)}>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "h1":
            return (
              <h1
                key={index}
                className="font-display text-xl sm:text-2xl leading-snug text-ink mb-6 pb-5 border-b border-surface-border"
              >
                {block.text}
              </h1>
            );
          case "h2":
            return (
              <h2 key={index} className="mt-9 mb-3 first:mt-0 flex items-start gap-2.5">
                <span
                  aria-hidden
                  className="mt-1.5 h-4 w-1 rounded-full bg-gradient-primary shrink-0"
                />
                <span className="h-display text-base sm:text-lg leading-snug text-ink">
                  {block.text}
                </span>
              </h2>
            );
          case "list":
            return (
              <ul key={index} className="my-4 space-y-2.5">
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex} className="flex gap-2.5 text-sm leading-[1.75] text-ink-dim">
                    <span aria-hidden className="text-primary shrink-0 mt-px">
                      •
                    </span>
                    <span className="min-w-0">{item}</span>
                  </li>
                ))}
              </ul>
            );
          case "paragraph":
            return (
              <p key={index} className="my-4 text-sm leading-[1.8] text-ink-dim first:mt-0 last:mb-0">
                {block.text}
              </p>
            );
        }
      })}
    </div>
  );
}
