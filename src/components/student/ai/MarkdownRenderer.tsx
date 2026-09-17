/**
 * Markdown renderer for AI Study Assistant responses.
 * Supports GFM (tables, lists), LaTeX maths (KaTeX), and syntax-highlighted
 * code blocks with a copy button.
 */
import { memo, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy } from "lucide-react";

import "katex/dist/katex.min.css";
import "highlight.js/styles/github-dark.css";

function CodeBlock({ className, children }: { className?: string; children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = String(children ?? "");
  const lang = className?.replace("language-", "") || "code";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="group relative my-3 overflow-hidden rounded-xl border border-hairline bg-ink-navy">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wide text-parchment/50">{lang}</span>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-parchment/70 transition-colors hover:bg-white/10 hover:text-parchment"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="overflow-x-auto px-3 py-3 text-[13px] leading-relaxed">
        <code className={className}>{children}</code>
      </pre>
    </div>
  );
}

export const MarkdownRenderer = memo(function MarkdownRenderer({ content }: { content: string }) {
  return (
    <div className="ai-prose text-[15px] leading-relaxed text-ink-navy">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          // rehype-highlight adds `hljs language-xxx` to <code> inside <pre>
          code({ className, children, node, ...rest }) {
            const isBlock = (node?.position?.start.line ?? 0) !== (node?.position?.end.line ?? 0) || String(children).includes("\n");
            if (isBlock) return <CodeBlock className={className ?? ""}>{children}</CodeBlock>;
            return (
              <code className="rounded bg-parchment px-1.5 py-0.5 font-mono text-[13px] text-brass-gold-soft" {...rest}>
                {children}
              </code>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer" className="text-brass-gold underline underline-offset-2 hover:text-brass-gold-soft">
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="my-3 overflow-x-auto">
                <table className="w-full border-collapse text-sm">{children}</table>
              </div>
            );
          },
          th({ children }) {
            return <th className="border border-hairline bg-parchment px-3 py-2 text-left font-semibold text-ink-navy">{children}</th>;
          },
          td({ children }) {
            return <td className="border border-hairline px-3 py-2 text-ink-navy">{children}</td>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
