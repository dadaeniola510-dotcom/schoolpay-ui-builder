import { useEffect, useRef, useState } from "react";
import { Copy, Loader2, RotateCcw, Send, Sparkles, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { MarkdownRenderer } from "@/components/student/ai/MarkdownRenderer";

type Msg = { role: "user" | "assistant"; content: string };

const PRINCIPAL_PROMPTS = [
  "Summarise how the school is doing this term",
  "Which classes have the lowest attendance, and what can we do?",
  "Draft a parent letter about the upcoming term events",
  "Write a staff meeting agenda for this week",
];
const TEACHER_PROMPTS = [
  "Which of my pupils need extra help?",
  "Write a lesson plan for my next class",
  "Draft a message to parents about attendance",
  "Create 10 test questions with a marking scheme",
];

async function streamStaffChat(
  messages: Msg[],
  signal: AbortSignal,
  onDelta: (t: string) => void,
): Promise<string | null> {
  let resp: Response;
  try {
    resp = await fetch("/api/ai/staff-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return "stopped";
    return "Could not reach the AI service.";
  }
  if (!resp.ok || !resp.body) {
    try {
      const j = await resp.json();
      if (j?.error) return String(j.error);
    } catch {
      /* ignore */
    }
    return `Request failed (${resp.status}).`;
  }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let err: string | null = null;
  for (;;) {
    let r: ReadableStreamReadResult<Uint8Array>;
    try {
      r = await reader.read();
    } catch {
      break;
    }
    if (r.done) break;
    buf += dec.decode(r.value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      try {
        const p = JSON.parse(line.slice(5).trim());
        if (typeof p.d === "string") onDelta(p.d);
        if (typeof p.error === "string") err = p.error;
      } catch {
        /* ignore */
      }
    }
  }
  return err;
}

export function StaffAiChat({ role }: { role: "principal" | "teacher" }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const prompts = role === "teacher" ? TEACHER_PROMPTS : PRINCIPAL_PROMPTS;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function run(history: Msg[]) {
    setError(null);
    setBusy(true);
    setMessages([...history, { role: "assistant", content: "" }]);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const err = await streamStaffChat(history, ctrl.signal, (t) =>
      setMessages((m) => {
        const copy = [...m];
        const last = copy[copy.length - 1];
        if (last?.role === "assistant") copy[copy.length - 1] = { ...last, content: last.content + t };
        return copy;
      }),
    );
    setBusy(false);
    abortRef.current = null;
    if (err && err !== "stopped") {
      setError(err);
      setMessages((m) => (m[m.length - 1]?.role === "assistant" && !m[m.length - 1]!.content ? m.slice(0, -1) : m));
    }
  }

  function send(text: string) {
    const t = text.trim();
    if (!t || busy) return;
    setInput("");
    void run([...messages, { role: "user", content: t }]);
  }

  function retry() {
    const hist = messages.filter((m) => m.content);
    if (hist.length && hist[hist.length - 1]!.role === "user") void run(hist);
  }

  return (
    <div className="flex h-[calc(100vh-14rem)] min-h-[420px] flex-col rounded-2xl border border-border bg-card">
      <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        {messages.length === 0 && (
          <div className="mx-auto max-w-xl py-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="font-display text-xl font-semibold">How can I help today?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              I can see a live summary of your school data and help you write, plan and analyse. I never change anything in the app.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {prompts.map((p) => (
                <button
                  key={p}
                  onClick={() => send(p)}
                  className="rounded-xl border border-border bg-background px-3 py-2.5 text-left text-sm transition hover:border-primary hover:bg-primary/5"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div
              className={
                m.role === "user"
                  ? "max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground"
                  : "max-w-[92%] rounded-2xl rounded-bl-sm bg-muted/60 px-4 py-3 text-sm"
              }
            >
              {m.role === "assistant" ? (
                m.content ? (
                  <>
                    <MarkdownRenderer content={m.content} />
                    {!busy && (
                      <button
                        onClick={() => {
                          void navigator.clipboard.writeText(m.content);
                          toast.success("Copied");
                        }}
                        className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                    )}
                  </>
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )
              ) : (
                m.content
              )}
            </div>
          </div>
        ))}
        {error && (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}{" "}
            <button onClick={retry} className="ml-1 inline-flex items-center gap-1 font-medium underline">
              <RotateCcw className="h-3 w-3" /> Try again
            </button>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="flex items-end gap-2 border-t border-border p-3"
      >
        {messages.length > 0 && (
          <button
            type="button"
            title="New chat"
            onClick={() => {
              abortRef.current?.abort();
              setMessages([]);
              setError(null);
              setBusy(false);
            }}
            className="rounded-lg p-2.5 text-muted-foreground hover:bg-muted"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder="Ask anything about your school or work…"
          className="max-h-32 min-h-[42px] flex-1 resize-none rounded-xl border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => abortRef.current?.abort()}
            className="rounded-xl bg-muted p-2.5 text-foreground"
            title="Stop"
          >
            <Square className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="rounded-xl bg-primary p-2.5 text-primary-foreground disabled:opacity-40"
            title="Send"
          >
            <Send className="h-4 w-4" />
          </button>
        )}
      </form>
    </div>
  );
}
