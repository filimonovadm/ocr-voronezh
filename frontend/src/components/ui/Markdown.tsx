import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

interface Props {
  content: string;
  className?: string;
}

export function Markdown({ content, className }: Props) {
  return (
    <div className={cn("text-sm text-ink-dim leading-relaxed", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="h-display text-xl text-ink mt-5 mb-2 first:mt-0 leading-tight">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="h-display text-lg text-ink mt-5 mb-2 first:mt-0 leading-tight">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="font-bold text-ink mt-4 mb-1.5 first:mt-0">{children}</h3>
          ),
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          strong: ({ children }) => <strong className="font-bold text-ink">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="text-primary font-semibold underline underline-offset-2 hover:text-primary-400 transition"
            >
              {children}
            </a>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 mb-3 space-y-1 marker:text-primary">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 mb-3 space-y-1 marker:text-ink-muted">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-primary/50 pl-4 my-3 text-ink-dim italic">
              {children}
            </blockquote>
          ),
          code: ({ children }) => (
            <code className="font-mono text-xs px-1.5 py-0.5 rounded-md bg-surface-hover text-ink border border-surface-border">
              {children}
            </code>
          ),
          pre: ({ children }) => (
            <pre className="font-mono text-xs p-3 my-3 rounded-xl bg-surface-hover border border-surface-border overflow-x-auto">
              {children}
            </pre>
          ),
          hr: () => <hr className="my-4 border-surface-border" />,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-surface-border">
              <table className="w-full text-left border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-surface-hover">{children}</thead>,
          th: ({ children }) => (
            <th className="px-3 py-2 text-xs font-bold uppercase tracking-wider text-ink border-b border-surface-border">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-sm border-b border-surface-border last:border-b-0">{children}</td>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
