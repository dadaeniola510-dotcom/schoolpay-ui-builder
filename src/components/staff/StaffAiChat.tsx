import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  BarChart3,
  CalendarDays,
  Check,
  ClipboardList,
  Copy,
  FileText,
  GraduationCap,
  Mail,
  RotateCcw,
  Sparkles,
  Square,
  SquarePen,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

import { MarkdownRenderer } from "@/components/student/ai/MarkdownRenderer";

type Msg = { role: "user" | "assistant"; content: string };

type Suggestion = { icon: LucideIcon; label: string; prompt: string };

/** Each role gets its own welcome, tone and starting points. */
const ROLE_CONFIG: Record<"principal" | "teacher", { title: string; intro: string; placeholder: string; suggestions: Suggestion[] }> = {
  principal: {
    title: "Your school assistant",
    intro: "I can read a live summary of your school and help you lead it: spot problems, write to parents and staff, and plan the term.",
    placeholder: "Ask about your school, or ask me to draft something…",
    suggestions: [
      { icon: BarChart3, label: "How is the school doing?", prompt: "Summarise how the school is doing this term: pupils, attendance, fees and anything I should act on." },
      { icon: Users, label: "Attendance concerns", prompt: "Which classes have the lowest attendance, and what can we do about it?" },
      { icon: Mail, label: "Letter to parents", prompt: "Draft a short, polite letter to parents about the upcoming term events. Leave blanks for dates." },
      { icon: ClipboardList, label: "Staff meeting agenda", prompt: "Write a staff meeting agenda for this week with timings." },
    ],
  },
  teacher: {
    title: "Your teaching assistant",
    intro: "I can see your classes and help you plan lessons, write tests and mark schemes, and follow up pupils who need support.",
    placeholder: "Ask for a lesson plan, test questions, a parent message…",
    suggestions: [
      { icon: GraduationCap, label: "Pupils who need help", prompt: "Which of my pupils need extra help, based on their attendance and scores?" },
      { icon: FileText, label: "Lesson plan", prompt: "Write a 40-minute lesson plan for my next class. Ask me the topic first if you need it." },
      { icon: ClipboardList, label: "Test with marking scheme", prompt: "Create 10 test questions with a marking scheme. Ask me for the class and topic first." },
      { icon: CalendarDays, label: "Message to parents", prompt: "Draft a polite message to parents about attendance." },
    ],
  },
};

function greeting(): string {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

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
  const { session } = useAuth();
  const cfg = ROLE_CONFIG[role];
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const firstName = (session?.name ?? "").split(" ")[0] || "";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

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

  function regenerate() {
    const hist = [...messages];
    while (hist.length && hist[hist.length - 1]!.role === "assistant") hist.pop();
    if (hist.length) void run(hist);
  }

  function newChat() {
    abortRef.current?.abort();
    setMessages([]);
    setError(null);
    setBusy(false);
  }

  const empty = messages.length === 0;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] w-full max-w-3xl flex-col">
      {!empty && (
        <div className="mb-2 flex justify-end">
          <button
            onClick={newChat}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <SquarePen className="size-3.5" /> New chat
          </button>
        </div>
      )}

      <div className="flex-1">
        {empty ? (
          <div className="flex flex-col items-center px-2 pb-6 pt-10 text-center sm:pt-16">
            <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-foreground text-background">
              <Sparkles className="size-6" />
            </span>
            <h2 className="font-display text-3xl font-semibold tracking-tight">
              {greeting()}
              {firstName ? `, ${firstName}` : ""}
            </h2>
            <p className="mt-1 text-sm font-medium text-foreground/80">{cfg.title}</p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{cfg.intro}</p>
            <div className="mt-8 flex w-full flex-wrap justify-center gap-2">
              {cfg.suggestions.map((s) => (
                <button
                  key={s.label}
                  onClick={() => send(s.prompt)}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm text-foreground shadow-sm transition hover:border-foreground/30 hover:bg-muted"
                >
                  <s.icon className="size-4 text-muted-foreground" />
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-7 pb-6 pt-2">
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-br-lg bg-muted px-4 py-2.5 text-[15px] leading-relaxed">
                    {m.content}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex gap-3">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-foreground text-background">
                    <Sparkles className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    {m.content ? (
                      <MarkdownRenderer content={m.content} />
                    ) : (
                      <div className="flex items-center gap-1 py-2" aria-label="Thinking">
                        {[0, 1, 2].map((d) => (
                          <span
                            key={d}
                            className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
                            style={{ animationDelay: `${d * 150}ms` }}
                          />
                        ))}
                      </div>
                    )}
                    {m.content && !(busy && i === messages.length - 1) && (
                      <div className="mt-2 flex items-center gap-1 text-muted-foreground">
                        <button
                          onClick={() => {
                            void navigator.clipboard.writeText(m.content);
                            setCopied(i);
                            setTimeout(() => setCopied(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition hover:bg-muted hover:text-foreground"
                        >
                          {copied === i ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                          {copied === i ? "Copied" : "Copy"}
                        </button>
                        {i === messages.length - 1 && (
                          <button
                            onClick={regenerate}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs transition hover:bg-muted hover:text-foreground"
                          >
                            <RotateCcw className="size-3.5" /> Regenerate
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            {error && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {error}{" "}
                <button onClick={retry} className="ml-1 inline-flex items-center gap-1 font-medium underline">
                  <RotateCcw className="size-3" /> Try again
                </button>
              </div>
            )}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <div
        className={cn(
          "sticky z-10 -mx-1 bg-gradient-to-t from-background via-background to-transparent px-1 pb-2 pt-4",
          role === "principal" ? "bottom-[4.5rem] lg:bottom-0" : "bottom-0",
        )}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-end gap-2 rounded-3xl border border-border bg-card p-2 pl-4 shadow-lg shadow-black/5 transition focus-within:border-foreground/30"
        >
          <textarea
            ref={taRef}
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
            placeholder={cfg.placeholder}
            className="max-h-44 min-h-[40px] flex-1 resize-none bg-transparent py-2 text-[15px] outline-none placeholder:text-muted-foreground"
          />
          {busy ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background"
              title="Stop"
              aria-label="Stop generating"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="grid size-10 shrink-0 place-items-center rounded-full bg-foreground text-background transition disabled:opacity-30"
              title="Send"
              aria-label="Send message"
            >
              <ArrowUp className="size-5" />
            </button>
          )}
        </form>
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          AI can make mistakes. Check important information. It reads your school data but never changes anything.
        </p>
      </div>
    </div>
  );
}
