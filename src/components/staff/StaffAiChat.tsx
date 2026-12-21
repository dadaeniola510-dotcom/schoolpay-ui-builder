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
  History,
  Mail,
  RotateCcw,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

import {
  deleteStaffChatServer,
  getStaffChatServer,
  listStaffChatsServer,
  type StaffChatSummary,
} from "@/lib/staff-chat-history.server";
import { MarkdownRenderer } from "@/components/student/ai/MarkdownRenderer";

type Msg = { role: "user" | "assistant"; content: string; status?: "pending" | "done" | "error"; error?: string | null };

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

type StreamPayload = { chatId: string | null; message: string; regenerate: boolean };

/** Streams the answer live. The server saves it either way, so a dropped connection loses nothing. */
async function streamStaffChat(
  payload: StreamPayload,
  signal: AbortSignal,
  onDelta: (t: string) => void,
  onChat: (id: string) => void,
): Promise<{ error: string | null; done: boolean; stopped: boolean }> {
  let resp: Response;
  try {
    resp = await fetch("/api/ai/staff-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") return { error: null, done: false, stopped: true };
    return { error: "Could not reach the AI service.", done: false, stopped: false };
  }
  if (!resp.ok || !resp.body) {
    try {
      const j = await resp.json();
      if (j?.error) return { error: String(j.error), done: false, stopped: false };
    } catch {
      /* ignore */
    }
    return { error: `Request failed (${resp.status}).`, done: false, stopped: false };
  }
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let err: string | null = null;
  let done = false;
  for (;;) {
    let r: ReadableStreamReadResult<Uint8Array>;
    try {
      r = await reader.read();
    } catch (e) {
      if ((e as Error).name === "AbortError") return { error: null, done: false, stopped: true };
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
        if (typeof p.chat === "string") onChat(p.chat);
        if (typeof p.d === "string") onDelta(p.d);
        if (typeof p.error === "string") err = p.error;
        if (p.done) done = true;
      } catch {
        /* ignore */
      }
    }
  }
  return { error: err, done, stopped: false };
}

function ago(iso: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hr ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function StaffAiChat({ role }: { role: "principal" | "teacher" }) {
  const { session } = useAuth();
  const cfg = ROLE_CONFIG[role];
  const [messages, setMessages] = useState<Msg[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [chats, setChats] = useState<StaffChatSummary[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const firstName = (session?.name ?? "").split(" ")[0] || "";

  const last = messages[messages.length - 1];
  const pending = last?.role === "assistant" && last.status === "pending";
  const failed = last?.role === "assistant" && last.status === "error" ? last : null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  async function refreshChats() {
    const r = await listStaffChatsServer();
    if (r.ok) setChats(r.chats);
    return r.ok ? r.chats : [];
  }

  async function openChat(id: string) {
    abortRef.current?.abort();
    setBusy(false);
    const r = await getStaffChatServer({ data: { chatId: id } });
    if (!r.ok) return;
    setChatId(id);
    setMessages(r.messages.map((m) => ({ role: m.role, content: m.content, status: m.status, error: m.error })));
    setShowHistory(false);
  }

  // On load: bring back the latest chat if it is still answering or was used recently.
  useEffect(() => {
    let alive = true;
    (async () => {
      const list = await refreshChats();
      const top = list[0];
      if (alive && top && (top.pending || Date.now() - new Date(top.updatedAt).getTime() < 6 * 3600 * 1000)) {
        await openChat(top.id);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // While an answer is still being written on the server, check for it every 2 seconds.
  useEffect(() => {
    if (!pending || busy || !chatId) return;
    const t = setInterval(async () => {
      const r = await getStaffChatServer({ data: { chatId } });
      if (r.ok) {
        setMessages(r.messages.map((m) => ({ role: m.role, content: m.content, status: m.status, error: m.error })));
        if (!r.messages.some((m) => m.status === "pending")) void refreshChats();
      }
    }, 2000);
    return () => clearInterval(t);
  }, [pending, busy, chatId]);

  async function run(text: string, regenerate = false) {
    setBusy(true);
    setMessages((m) => {
      const base = regenerate ? m.slice(0, lastUserIndex(m) + 1) : m;
      return [
        ...base,
        ...(regenerate ? [] : [{ role: "user" as const, content: text }]),
        { role: "assistant" as const, content: "", status: "pending" as const },
      ];
    });
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let cid = chatId;
    const res = await streamStaffChat(
      { chatId, message: text, regenerate },
      ctrl.signal,
      (t) =>
        setMessages((m) => {
          const copy = [...m];
          const l = copy[copy.length - 1];
          if (l?.role === "assistant") copy[copy.length - 1] = { ...l, content: l.content + t };
          return copy;
        }),
      (id) => {
        cid = id;
        setChatId(id);
      },
    );
    setBusy(false);
    abortRef.current = null;
    if (res.error) {
      setMessages((m) => {
        const copy = [...m];
        const l = copy[copy.length - 1];
        if (l?.role === "assistant") copy[copy.length - 1] = { ...l, status: "error", error: res.error };
        return copy;
      });
    } else if (res.done) {
      setMessages((m) => {
        const copy = [...m];
        const l = copy[copy.length - 1];
        if (l?.role === "assistant") copy[copy.length - 1] = { ...l, status: "done" };
        return copy;
      });
    } else if (cid) {
      // Connection dropped or stopped: the answer keeps being written and saved on the server.
      const r = await getStaffChatServer({ data: { chatId: cid } });
      if (r.ok) setMessages(r.messages.map((m) => ({ role: m.role, content: m.content, status: m.status, error: m.error })));
    }
    void refreshChats();
  }

  function lastUserIndex(m: Msg[]): number {
    for (let i = m.length - 1; i >= 0; i--) if (m[i]!.role === "user") return i;
    return -1;
  }

  function send(text: string) {
    const t = text.trim();
    if (!t || busy || pending) return;
    setInput("");
    void run(t);
  }

  function retry() {
    if (busy) return;
    void run("", true);
  }

  async function removeChat(id: string) {
    await deleteStaffChatServer({ data: { chatId: id } });
    if (id === chatId) newChat();
    void refreshChats();
  }

  function newChat() {
    abortRef.current?.abort();
    setMessages([]);
    setChatId(null);
    setBusy(false);
    setShowHistory(false);
  }

  const empty = messages.length === 0;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-12rem)] w-full max-w-3xl flex-col">
      <div className="mb-2 flex items-center justify-end gap-1">
        <button
          onClick={() => {
            setShowHistory((v) => !v);
            void refreshChats();
          }}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition hover:bg-muted hover:text-foreground",
            showHistory ? "bg-muted text-foreground" : "text-muted-foreground",
          )}
        >
          <History className="size-3.5" /> History
        </button>
        {!empty && (
          <button
            onClick={newChat}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <SquarePen className="size-3.5" /> New chat
          </button>
        )}
      </div>

      {showHistory && (
        <div className="mb-4 rounded-2xl border border-border bg-card p-2 shadow-sm">
          <div className="flex items-center justify-between px-2 py-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Your chats</p>
            <button onClick={() => setShowHistory(false)} aria-label="Close history" className="rounded-md p-1 text-muted-foreground hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          {chats.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">Your conversations will be saved here.</p>
          ) : (
            <ul className="max-h-72 space-y-0.5 overflow-y-auto">
              {chats.map((c) => (
                <li key={c.id} className="group flex items-center gap-1">
                  <button
                    onClick={() => void openChat(c.id)}
                    className={cn(
                      "flex min-w-0 flex-1 flex-col rounded-xl px-3 py-2 text-left transition hover:bg-muted",
                      c.id === chatId && "bg-muted",
                    )}
                  >
                    <span className="truncate text-sm font-medium">{c.title}</span>
                    <span className="text-[11px] text-muted-foreground">{c.pending ? "Answering…" : ago(c.updatedAt)}</span>
                  </button>
                  <button
                    onClick={() => void removeChat(c.id)}
                    aria-label="Delete chat"
                    className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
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
                    {m.content ? <MarkdownRenderer content={m.content} /> : null}
                    {m.status === "pending" && (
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
                    {m.status === "pending" && !busy && (
                      <p className="text-xs text-muted-foreground">Still working on this. You can leave and come back, your answer will be saved.</p>
                    )}
                    {m.content && m.status !== "pending" && (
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
                            onClick={retry}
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
            {failed && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {failed.error || "Something went wrong."}{" "}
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
          {busy || pending ? (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              disabled={!busy}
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
