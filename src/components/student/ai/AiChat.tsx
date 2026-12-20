/**
 * AI Study Assistant — full chat interface.
 * Real multi-turn Gemini chat, conversation persistence, study modes, web
 * research toggle, quick-action buttons, image/voice input, markdown + maths.
 */
import {
  AlertCircle,
  ArrowDown,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  GraduationCap,
  Highlighter,
  Lightbulb,
  ListChecks,
  Loader2,
  type LucideIcon,
  ArrowUp,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pencil,
  Search,
  Send,
  Sparkles,
  StopCircle,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  deleteConversation,
  getConversationMessages,
  listConversations,
  renameConversation,
  streamChat,
  type AiConversation,
  type AiMessage,
  type AiSource,
  type SearchStatus,
} from "@/lib/ai-chat-client";
import { useStudent } from "@/components/student/context";
import { cn } from "@/lib/utils";
import { MarkdownRenderer } from "./MarkdownRenderer";

const MODES: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "Tutor", label: "Tutor", icon: GraduationCap },
  { id: "Homework", label: "Homework", icon: Pencil },
  { id: "Research", label: "Research", icon: Globe },
  { id: "Calculator", label: "Calculator", icon: Zap },
  { id: "Revision", label: "Revision", icon: Highlighter },
  { id: "Quiz", label: "Quiz", icon: ListChecks },
];

const QUICK_PROMPTS = [
  { label: "Explain my lesson", icon: GraduationCap, prompt: "Explain what we covered in class today in a way I can easily understand." },
  { label: "Help with homework", icon: Pencil, prompt: "Help me understand and work through my homework. I'll share the question." },
  { label: "Solve a calculation", icon: Zap, prompt: "Solve this step by step and show all working: " },
  { label: "Research a topic", icon: Globe, prompt: "Research the following topic with reliable sources and cite them: ", research: true },
  { label: "Quiz me", icon: ListChecks, prompt: "Quiz me on a topic. Ask one question at a time, wait for my answer, then mark it.", mode: "Quiz" },
  { label: "Summarise my notes", icon: Highlighter, prompt: "Summarise the key points from my class notes." },
  { label: "Prepare me for an exam", icon: Sparkles, prompt: "Prepare me for an exam. Give me likely areas to revise and practice questions (labelled as practice)." },
];

const ACTIONS: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "simpler", label: "Explain Simpler", icon: Lightbulb },
  { id: "example", label: "Give an Example", icon: Sparkles },
  { id: "steps", label: "Show Steps", icon: ListChecks },
  { id: "test", label: "Test Me", icon: GraduationCap },
  { id: "summarize", label: "Summarise", icon: Highlighter },
  { id: "flashcards", label: "Flashcards", icon: Copy },
];

type LocalMessage = AiMessage & {
  pending?: boolean;
  error?: string;
  errorType?: "rate_limit" | "daily_quota" | "error";
  feedback?: "like" | "dislike";
};

export function AiChat() {
  const { pupil, className, schoolName } = useStudent();
  const studentName = pupil ? `${pupil.first_name ?? ""} ${pupil.last_name ?? ""}`.trim() : "Student";

  const [conversations, setConversations] = useState<AiConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState("Tutor");
  const [webResearch, setWebResearch] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [search, setSearch] = useState("");
  const [image, setImage] = useState<{ mimeType: string; data: string; name: string } | null>(null);
  const [listening, setListening] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [retrySeconds, setRetrySeconds] = useState<number | null>(null);
  const [searchStatus, setSearchStatus] = useState<SearchStatus | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<unknown>(null);

  /* ----------------------------- consume dashboard starter ----------------------------- */
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem("ai-assistant-starter");
      if (!raw) return;
      sessionStorage.removeItem("ai-assistant-starter");
      const s = JSON.parse(raw) as { prompt?: string; mode?: string; research?: boolean };
      if (s.mode) setMode(s.mode);
      if (s.research) setWebResearch(true);
      if (s.prompt) setDraft(s.prompt);
    } catch {
      /* ignore */
    }
  }, []);

  /* ----------------------------- load conversations ----------------------------- */
  const refreshConversations = useCallback(async (selectId?: string) => {
    const list = await listConversations();
    setConversations(list);
    if (selectId) setActiveId(selectId);
    else if (list.length && !activeId) setActiveId(list[0]!.id);
    setLoadingConversations(false);
  }, [activeId]);

  useEffect(() => {
    refreshConversations();
  }, [refreshConversations]);

  /* ----------------------------- load messages ----------------------------- */
  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setLoadingMessages(true);
    getConversationMessages(activeId).then((m) => {
      if (!cancelled) {
        setMessages(m);
        setLoadingMessages(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  /* ----------------------------- auto-scroll ----------------------------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, streaming]);

  /* ----------------------------- send a message ----------------------------- */
  const send = useCallback(
    async (opts: { text?: string; action?: string; regenerate?: boolean; presetMode?: string; presetResearch?: boolean } = {}) => {
      const text = opts.text ?? draft;
      const trimmed = text.trim();
      if ((!trimmed && !opts.action && !opts.regenerate) || streaming) return;

      const useMode = opts.presetMode ?? mode;
      const useResearch = opts.presetResearch ?? webResearch;

      // Optimistic user message (unless regenerating / action-only)
      let optimistic: LocalMessage | null = null;
      if (!opts.regenerate && !opts.action) {
        optimistic = {
          id: `temp-${Date.now()}`,
          role: "user",
          content: trimmed,
          sources: null,
          created_at: new Date().toISOString(),
          pending: false,
        };
        setMessages((m) => [...m, optimistic!]);
      }
      if (!opts.regenerate && !opts.action) setDraft("");
      if (!opts.regenerate) setImage(null);

      // Assistant placeholder
      const placeholderId = `temp-assist-${Date.now()}`;
      setMessages((m) => [
        ...m,
        { id: placeholderId, role: "assistant", content: "", sources: null, created_at: new Date().toISOString(), pending: true },
      ]);
      setStreaming(true);
      setSearchStatus(null);

      const controller = new AbortController();
      abortRef.current = controller;

      let acc = "";
      const result = await streamChat({
        conversationId: activeId,
        message: opts.action ? "" : trimmed,
        mode: useMode,
        webResearch: useResearch,
        action: opts.action ?? "",
        regenerate: opts.regenerate ?? false,
        image: image ? { mimeType: image.mimeType, data: image.data } : null,
        signal: controller.signal,
        onDelta: (d) => {
          acc += d;
          setRetrySeconds(null);
          setMessages((m) => m.map((x) => (x.id === placeholderId ? { ...x, content: acc, pending: true } : x)));
        },
        onRetry: (seconds) => {
          setRetrySeconds(seconds);
        },
        onSearchStatus: (status) => {
          setSearchStatus(status);
        },
        onConversationId: (id) => {
          setActiveId(id);
          refreshConversations(id);
        },
        onError: (err, errorType) => {
          setRetrySeconds(null);
          setMessages((m) =>
            m.map((x) => (x.id === placeholderId ? { ...x, error: err, errorType: errorType ?? "error", pending: false } : x)),
          );
        },
        onDone: (sources) => {
          setRetrySeconds(null);
          setMessages((m) => m.map((x) => (x.id === placeholderId ? { ...x, sources, pending: false } : x)));
        },
      });

      setStreaming(false);
      setRetrySeconds(null);
      abortRef.current = null;

      // Replace placeholder with the persisted message when it arrives
      if (result.conversationId) {
        const fresh = await getConversationMessages(result.conversationId);
        setMessages(fresh);
        refreshConversations(result.conversationId);
      }
      const errMsg = result.error;
      if (errMsg && errMsg !== "stopped" && !acc) {
        setMessages((m) =>
          m.map((x) => (x.id === placeholderId ? { ...x, error: errMsg, errorType: "error", pending: false } : x)),
        );
      }
      void optimistic;
    },
    [activeId, draft, mode, webResearch, image, streaming, refreshConversations],
  );

  /* ----------------------------- stop ----------------------------- */
  const stop = useCallback(() => {
    abortRef.current?.abort();
    setStreaming(false);
    setRetrySeconds(null);
  }, []);

  /* ----------------------------- new chat ----------------------------- */
  const newChat = useCallback(() => {
    setActiveId(null);
    setMessages([]);
    setDraft("");
    setImage(null);
    setSidebarOpen(false);
    setMode("Tutor");
  }, []);

  /* ----------------------------- rename / delete ----------------------------- */
  const startRename = (c: AiConversation) => {
    setRenamingId(c.id);
    setRenameValue(c.title);
  };
  const commitRename = async () => {
    if (!renamingId) return;
    const title = renameValue.trim() || "Untitled";
    await renameConversation(renamingId, title);
    setRenamingId(null);
    refreshConversations();
  };
  const removeConversation = async (c: AiConversation) => {
    if (!confirm("Delete this conversation? This cannot be undone.")) return;
    await deleteConversation(c.id);
    if (activeId === c.id) {
      setActiveId(null);
      setMessages([]);
    }
    refreshConversations();
  };

  /* ----------------------------- image input ----------------------------- */
  const onFile = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(",")[1] ?? "";
      setImage({ mimeType: file.type, data: base64, name: file.name });
    };
    reader.readAsDataURL(file);
  };

  /* ----------------------------- voice input ----------------------------- */
  const toggleVoice = () => {
    const SR = (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }).SpeechRecognition
      ?? (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    if (!SR) {
      alert("Voice input is not supported on this browser. You can type your question instead.");
      return;
    }
    if (listening) {
      (recognitionRef.current as { stop?: () => void } | null)?.stop?.();
      setListening(false);
      return;
    }
    const rec = new (SR as new () => { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null })();
    rec.lang = "en-NG";
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = Array.from(e.results).map((r) => r[0]!.transcript).join(" ");
      setDraft((d) => (d ? d + " " : "") + text);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const speak = (text: string) => {
    if (!("speechSynthesis" in window)) return;
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`>|]/g, ""));
    u.rate = 1;
    u.lang = "en-NG";
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  };

  const filtered = conversations.filter((c) => c.title.toLowerCase().includes(search.toLowerCase()));
  const activeConv = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="surface-card flex h-[calc(100vh-9rem)] min-h-[560px] overflow-hidden">
      {/* Sidebar */}
      <div
        className={cn(
          "absolute inset-y-0 left-0 z-30 w-72 shrink-0 flex-col border-r border-hairline bg-parchment lg:relative lg:flex",
          sidebarOpen ? "flex" : "hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2 p-3">
          <button
            onClick={newChat}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-ink-navy px-3 py-2.5 text-sm font-medium text-parchment transition-opacity hover:opacity-90"
          >
            <MessageSquarePlus className="size-4" /> New chat
          </button>
          <button className="lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar">
            <X className="size-5 text-slate" />
          </button>
        </div>
        <div className="px-3 pb-2">
          <div className="flex items-center gap-2 rounded-lg border border-hairline bg-pure-white px-2.5 py-2">
            <Search className="size-4 text-slate" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations"
              className="w-full bg-transparent text-sm text-ink-navy outline-none placeholder:text-slate"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3">
          {loadingConversations ? (
            <p className="px-2 py-4 text-xs text-slate">Loading…</p>
          ) : filtered.length === 0 ? (
            <p className="px-2 py-4 text-xs text-slate">No conversations yet.</p>
          ) : (
            <ul className="space-y-1">
              {filtered.map((c) => (
                <li key={c.id}>
                  <div
                    className={cn(
                      "group flex items-center gap-1 rounded-lg px-2.5 py-2 transition-colors",
                      c.id === activeId ? "bg-ink-navy/5" : "hover:bg-ink-navy/5",
                    )}
                  >
                    {renamingId === c.id ? (
                      <input
                        autoFocus
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={(e) => e.key === "Enter" && commitRename()}
                        className="w-full rounded border border-hairline bg-pure-white px-1.5 py-1 text-sm text-ink-navy outline-none"
                      />
                    ) : (
                      <button
                        onClick={() => {
                          setActiveId(c.id);
                          setSidebarOpen(false);
                        }}
                        className="flex-1 truncate text-left text-sm text-ink-navy"
                      >
                        {c.title}
                      </button>
                    )}
                    <button onClick={() => startRename(c)} className="opacity-0 transition-opacity group-hover:opacity-100" aria-label="Rename">
                      <Pencil className="size-3.5 text-slate hover:text-ink-navy" />
                    </button>
                    <button onClick={() => removeConversation(c)} className="opacity-0 transition-opacity group-hover:opacity-100" aria-label="Delete">
                      <Trash2 className="size-3.5 text-slate hover:text-red-600" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {sidebarOpen && <div className="fixed inset-0 z-20 bg-ink-navy/40 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      {/* Main panel */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-3">
          <button className="lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar">
            <MessageSquarePlus className="size-5 text-ink-navy" />
          </button>
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-ink-navy text-brass-gold">
              <Bot className="size-4.5" />
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-ink-navy">AI Study Assistant</p>
              <p className="text-[11px] text-slate">
                {studentName} · {className ?? schoolName ?? "Your school"}
              </p>
            </div>
          </div>

          <div className="ml-auto flex items-center gap-2">
            {/* Mode menu */}
            <div className="relative">
              <button
                onClick={() => setShowModeMenu((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-pure-white px-2.5 py-1.5 text-xs font-medium text-ink-navy transition-colors hover:bg-parchment"
              >
                {(() => {
                  const M = MODES.find((m) => m.id === mode) ?? MODES[0]!;
                  return <M.icon className="size-3.5 text-brass-gold" />;
                })()}
                {mode} <ChevronDown className="size-3 text-slate" />
              </button>
              {showModeMenu && (
                <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-lg border border-hairline bg-pure-white shadow-lift">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setMode(m.id);
                        setShowModeMenu(false);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-parchment",
                        m.id === mode ? "bg-parchment text-brass-gold-soft" : "text-ink-navy",
                      )}
                    >
                      <m.icon className="size-3.5 text-brass-gold" /> {m.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* Web research toggle */}
            <button
              onClick={() => setWebResearch((s) => !s)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
                webResearch
                  ? "border-deep-emerald/40 bg-deep-emerald/10 text-deep-emerald"
                  : "border-hairline bg-pure-white text-slate hover:bg-parchment",
              )}
              title="Search the live internet for current information with cited sources"
            >
              <Globe className="size-3.5" />
              {webResearch ? "Web Research ON" : "Web Research"}
            </button>
          </div>
        </header>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-5">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-10 text-center">
              <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-ink-navy text-brass-gold">
                <Sparkles className="size-7" />
              </span>
              <p className="font-display text-3xl font-semibold tracking-tight text-ink-navy">Hi {pupil?.first_name ?? "there"} 👋</p>
              <p className="mt-2 text-sm text-slate">
                I'm your personal AI tutor. Ask me anything, work through homework, research a topic, or quiz yourself.
              </p>
              <div className="mt-8 flex w-full flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q.label}
                    onClick={() =>
                      send({ text: q.prompt, presetMode: q.mode ?? mode, presetResearch: q.research ?? webResearch })
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-hairline bg-pure-white px-4 py-2 text-left shadow-sm transition-colors hover:border-ink-navy/30 hover:bg-parchment"
                  >
                    <q.icon className="size-4 shrink-0 text-slate" />
                    <span className="text-sm text-ink-navy">{q.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((m, i) => (
                <MessageBubble
                  key={m.id}
                  message={m}
                  isLast={i === messages.length - 1}
                  streaming={streaming}
                  retrySeconds={i === messages.length - 1 ? retrySeconds : null}
                  searchStatus={i === messages.length - 1 ? searchStatus : null}
                  onRegenerate={() => send({ regenerate: true })}
                  onAction={(a) => send({ action: a })}
                  onSpeak={() => speak(m.content)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Scroll-to-bottom (when streaming) */}
        {streaming && (
          <button
            onClick={() => {
              const el = scrollRef.current;
              if (el) el.scrollTop = el.scrollHeight;
            }}
            className="absolute bottom-28 left-1/2 z-10 -translate-x-1/2 rounded-full border border-hairline bg-pure-white p-2 text-slate shadow-sm"
            aria-label="Scroll to bottom"
          >
            <ArrowDown className="size-4" />
          </button>
        )}

        {/* Composer */}
        <div className="bg-gradient-to-t from-background via-background to-transparent px-4 pb-3 pt-2">
          {image && (
            <div className="mb-2 inline-flex items-center gap-2 rounded-lg border border-hairline bg-pure-white px-2.5 py-1.5 text-xs text-ink-navy">
              <span className="truncate max-w-[200px]">📎 {image.name}</span>
              <button onClick={() => setImage(null)} aria-label="Remove attachment">
                <X className="size-3.5 text-slate hover:text-red-600" />
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!streaming) send();
            }}
            className="mx-auto flex max-w-3xl items-end gap-2 rounded-3xl border border-hairline bg-pure-white p-2 shadow-lg shadow-black/5 transition focus-within:border-ink-navy/30"
          >
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
              disabled
            />
            <button
              type="button"
              disabled
              title="Image upload is not available — the current AI model is text-only"
              className="grid size-9 shrink-0 place-items-center rounded-lg text-slate/40 cursor-not-allowed"
              aria-label="Image upload unavailable (text-only model)"
            >
              <Sparkles className="size-4.5" />
            </button>
            <button type="button" onClick={toggleVoice} className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors", listening ? "bg-red-100 text-red-600" : "text-slate hover:bg-parchment hover:text-ink-navy")} aria-label="Voice input">
              {listening ? <MicOff className="size-4.5" /> : <Mic className="size-4.5" />}
            </button>
            <textarea
              ref={draftRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (!streaming) send();
                }
              }}
              rows={1}
              placeholder="Ask me anything, like “Explain photosynthesis”"
              className="max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-ink-navy outline-none placeholder:text-slate"
            />
            {streaming ? (
              <button type="button" onClick={stop} className="grid size-10 shrink-0 place-items-center rounded-full bg-ink-navy text-parchment hover:opacity-90" aria-label="Stop generating">
                <StopCircle className="size-4.5" />
              </button>
            ) : (
              <button type="submit" disabled={!draft.trim() && !image} className="grid size-10 shrink-0 place-items-center rounded-full bg-ink-navy text-parchment transition-opacity hover:opacity-90 disabled:opacity-30" aria-label="Send message">
                <ArrowUp className="size-5" />
              </button>
            )}
          </form>
          <p className="mt-2 text-center text-[11px] text-slate">
            AI can make mistakes. Check important information. Your conversations are private to you.
          </p>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- Message bubble ----------------------------- */

function MessageBubble({
  message,
  isLast,
  streaming,
  retrySeconds,
  searchStatus,
  onRegenerate,
  onAction,
  onSpeak,
}: {
  message: LocalMessage;
  isLast: boolean;
  streaming: boolean;
  retrySeconds?: number | null;
  searchStatus?: SearchStatus | null;
  onRegenerate: () => void;
  onAction: (action: string) => void;
  onSpeak: () => void;
}) {
  const isDailyQuota = message.errorType === "daily_quota";
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-parchment px-4 py-2.5 text-[15px] leading-relaxed text-ink-navy whitespace-pre-wrap">
          {message.content}
        </div>
      </div>
    );
  }

  const showActions = isLast && !message.pending && !message.error && message.content.trim().length > 0;

  return (
    <div className="flex gap-3">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-ink-navy text-brass-gold">
        <Sparkles className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        {message.pending && !message.content ? (
          <div className="flex items-center gap-2 py-2 text-slate">
            {retrySeconds ? <Loader2 className="size-4 animate-spin" /> : null}
            {retrySeconds ? (
              <span>
                <span className="font-medium text-ink-navy">The AI is very busy right now.</span>{" "}
                Automatically retrying in {retrySeconds}s — please wait, no need to resend.
              </span>
            ) : (
              <span className="flex items-center gap-1" aria-label="Thinking">
                {[0, 1, 2].map((d) => (
                  <span key={d} className="size-1.5 animate-bounce rounded-full bg-slate/60" style={{ animationDelay: `${d * 150}ms` }} />
                ))}
              </span>
            )}
          </div>
        ) : (
          <div className="py-0.5">
            {message.error ? (
              <div className="space-y-2">
                <p className={cn("text-sm", isDailyQuota ? "text-ink-navy" : "text-red-600")}>
                  {message.error}
                </p>
                {isDailyQuota ? (
                  <p className="text-xs text-slate">
                    You don't need to keep trying — the limit resets automatically tomorrow. Your saved conversations are still here to read anytime.
                  </p>
                ) : (
                  <button
                    onClick={onRegenerate}
                    disabled={streaming}
                    className="text-sm text-brass-gold underline underline-offset-2 hover:text-brass-gold-soft disabled:opacity-40"
                  >
                    Try again
                  </button>
                )}
              </div>
            ) : (
              <>
                <MarkdownRenderer content={message.content || (message.pending ? "" : "")} />
                {message.pending && <span className="ml-0.5 inline-block size-2.5 translate-y-0.5 animate-pulse rounded-full bg-brass-gold" />}
              </>
            )}
          </div>
        )}

        {/* Sources — platform knowledge + web citations */}
        {message.sources && message.sources.length > 0 && (
          <SourcesList sources={message.sources} />
        )}

        {/* Search status (only for the latest message) */}
        {isLast && searchStatus && !message.error && (
          <SearchStatusBadge status={searchStatus} />
        )}

        {/* Action row */}
        {showActions && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button onClick={copy} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate transition-colors hover:bg-parchment hover:text-ink-navy">
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />} Copy
            </button>
            <button onClick={onSpeak} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate transition-colors hover:bg-parchment hover:text-ink-navy">
              <Volume2 className="size-3" /> Read
            </button>
            <button onClick={onRegenerate} disabled={streaming} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate transition-colors hover:bg-parchment hover:text-ink-navy disabled:opacity-40">
              <Sparkles className="size-3" /> Regenerate
            </button>
            <span className="mx-1 h-3 w-px bg-hairline" />
            {ACTIONS.map((a) => (
              <button
                key={a.id}
                onClick={() => onAction(a.id)}
                disabled={streaming}
                className="inline-flex items-center gap-1 rounded-md border border-hairline bg-pure-white px-2 py-1 text-[11px] text-ink-navy transition-colors hover:bg-parchment disabled:opacity-40"
              >
                <a.icon className="size-3 text-brass-gold" /> {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ----------------------------- Sources list ----------------------------- */

const PLATFORM_LABELS: Record<string, string> = {
  note: "School Note",
  homework: "Homework",
  library: "Shared Library",
  past_question: "Past Question",
};

function SourcesList({ sources }: { sources: AiSource[] }) {
  const platform = sources.filter((s) => s.kind === "platform");
  const web = sources.filter((s) => s.kind === "web");

  return (
    <div className="mt-2 space-y-2">
      {platform.length > 0 && (
        <div className="rounded-lg border border-hairline bg-parchment/50 px-3 py-2">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate">
            <BookOpen className="size-3 text-brass-gold" /> From your school
          </p>
          <ol className="space-y-1">
            {platform.map((s, i) => (
              <li key={`p${i}`} className="flex gap-1.5 text-xs">
                <span className="font-mono text-brass-gold">{i + 1}.</span>
                <span className="min-w-0">
                  <span className="text-slate">{PLATFORM_LABELS[s.type ?? "note"]}: </span>
                  <a
                    href={s.uri}
                    target={s.uri.startsWith("http") ? "_blank" : undefined}
                    rel={s.uri.startsWith("http") ? "noopener noreferrer" : undefined}
                    className="text-deep-emerald underline underline-offset-2 hover:text-brass-gold"
                  >
                    {s.title}
                  </a>
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {web.length > 0 && (
        <div className="rounded-lg border border-hairline bg-parchment/50 px-3 py-2">
          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate">
            <Globe className="size-3 text-deep-emerald" /> From the web
          </p>
          <ol className="space-y-1">
            {web.map((s, i) => (
              <li key={`w${i}`} className="flex gap-1.5 text-xs">
                <span className="font-mono text-deep-emerald">{i + 1}.</span>
                <span className="min-w-0">
                  <a
                    href={s.uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-deep-emerald underline underline-offset-2 hover:text-brass-gold"
                  >
                    {s.title}
                  </a>
                  {s.domain && <span className="text-slate"> · {s.domain}</span>}
                  <ExternalLink className="ml-1 inline size-2.5 text-slate" />
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

/* ----------------------------- Search status badge ----------------------------- */

function SearchStatusBadge({ status }: { status: SearchStatus }) {
  if (status.webError) {
    return (
      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate">
        <AlertCircle className="size-3 text-amber-600" />
        <span>{status.webError}</span>
      </div>
    );
  }
  const parts: string[] = [];
  if (status.platformResults > 0) parts.push(`${status.platformResults} school source${status.platformResults > 1 ? "s" : ""}`);
  if (status.webResearch && status.webResults > 0) parts.push(`${status.webResults} web source${status.webResults > 1 ? "s" : ""}`);
  if (parts.length === 0) return null;
  return (
    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate">
      <Search className="size-3 text-brass-gold" />
      <span>Searched: {parts.join(" · ")}</span>
    </div>
  );
}
