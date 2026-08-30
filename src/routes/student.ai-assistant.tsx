import { createFileRoute } from "@tanstack/react-router";
import { MessageSquarePlus, Send, Sparkles } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/student/StudentShell";
import { VerifiedBadge } from "@/components/VerifiedBadgeStudent";
import { chatSessions } from "@/data/student-mock";

export const Route = createFileRoute("/student/ai-assistant")({
  head: () => ({
    meta: [
      { title: "AI Study Assistant — SchoolPay Lite" },
      {
        name: "description",
        content: "Work through any subject question step by step with your study assistant.",
      },
      { property: "og:title", content: "AI Study Assistant — SchoolPay Lite" },
      {
        property: "og:description",
        content: "Work through any subject question step by step with your study assistant.",
      },
    ],
  }),
  component: AssistantPage,
});

const starters = [
  "Explain long division with a worked example",
  "Give me five practice questions on indices",
  "Summarise the water cycle in six lines",
];

function AssistantPage() {
  const [activeId, setActiveId] = useState(chatSessions[0]!.id);
  const [draft, setDraft] = useState("");
  const active = chatSessions.find((s) => s.id === activeId)!;

  return (
    <>
      <PageHeader
        title="AI Study Assistant"
        subtitle="Ask about anything you are studying. Your past conversations stay on the left."
      />

      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <aside className="surface-card h-fit p-4">
          <button className="mb-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink-navy px-3 py-2.5 text-sm font-medium text-parchment hover:opacity-90">
            <MessageSquarePlus className="size-4" /> New conversation
          </button>
          <p className="mb-2 px-1 text-[11px] tracking-[0.14em] text-slate uppercase">History</p>
          <ul className="space-y-1">
            {chatSessions.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => setActiveId(s.id)}
                  className={
                    s.id === activeId
                      ? "w-full rounded-lg bg-parchment px-3 py-2 text-left"
                      : "w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-parchment"
                  }
                >
                  <span className="block truncate text-sm text-ink-navy">{s.title}</span>
                  <span className="block text-xs text-slate">{s.when}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="surface-card flex min-h-[560px] flex-col">
          <header className="flex items-center gap-3 border-b border-hairline px-5 py-4">
            <VerifiedBadge size={26} />
            <div>
              <p className="text-sm font-medium text-ink-navy">{active.title}</p>
              <p className="font-mono text-xs text-slate">
                {active.id} · {active.when}
              </p>
            </div>
          </header>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-6">
            {active.messages.map((m, i) => (
              <div
                key={i}
                className={m.role === "student" ? "flex justify-end" : "flex justify-start"}
              >
                <p
                  className={
                    m.role === "student"
                      ? "max-w-[80%] rounded-2xl rounded-br-md bg-ink-navy px-4 py-3 text-sm text-parchment"
                      : "max-w-[80%] rounded-2xl rounded-bl-md bg-parchment px-4 py-3 text-sm text-ink-navy"
                  }
                >
                  {m.text}
                </p>
              </div>
            ))}
          </div>

          <div className="border-t border-hairline px-5 py-4">
            <div className="mb-3 flex flex-wrap gap-2">
              {starters.map((s) => (
                <button
                  key={s}
                  onClick={() => setDraft(s)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1.5 text-xs text-slate transition-colors hover:bg-parchment hover:text-ink-navy"
                >
                  <Sparkles className="size-3 text-brass-gold" /> {s}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => e.preventDefault()}
              className="flex items-end gap-2 rounded-xl border border-hairline bg-pure-white p-2"
            >
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={1}
                placeholder="Ask a question about your schoolwork"
                aria-label="Message the study assistant"
                className="max-h-32 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-ink-navy outline-none placeholder:text-slate"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="grid size-10 shrink-0 place-items-center rounded-lg bg-brass-gold text-ink-navy hover:opacity-90"
              >
                <Send className="size-4" />
              </button>
            </form>
            <p className="mt-2 text-xs text-slate">
              Preview only — replies in this conversation are sample answers.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
