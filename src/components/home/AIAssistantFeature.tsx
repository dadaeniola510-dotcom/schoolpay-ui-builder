import { Reveal } from "@/components/motion/Reveal";

const MODES = [
  { label: "Tutor" },
  { label: "Homework" },
  { label: "Research" },
  { label: "Calculator" },
  { label: "Revision" },
  { label: "Quiz" },
];

export function AIAssistantFeature() {
  return (
    <section id="ai-assistant" className="border-t border-border/70">
      <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 sm:py-24">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
          {/* Text column */}
          <div className="min-w-0">
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                <span className="inline-block size-1.5 rounded-full bg-brass" aria-hidden="true" />
                AI Study Assistant
              </span>
            </Reveal>

            <Reveal delay={80}>
              <h2 className="mt-5 font-display text-3xl leading-tight font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
                A personal AI tutor for every student.
              </h2>
            </Reveal>

            <Reveal delay={160}>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-muted-foreground">
                Students ask questions, work through homework, research topics and quiz
                themselves — with clear, step-by-step explanations in plain language.
                Conversations are private to each student.
              </p>
            </Reveal>

            <Reveal delay={220}>
              <div className="mt-6 flex flex-wrap gap-2">
                {MODES.map((m) => (
                  <span
                    key={m.label}
                    className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground"
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </Reveal>

            <Reveal delay={280}>
              <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
                Supports formatted explanations, maths notation, code blocks and optional
                web research with cited sources. Built on Google Gemini.
              </p>
            </Reveal>
          </div>

          {/* Chat visual column */}
          <Reveal delay={120} className="min-w-0">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lift">
              {/* Chat header */}
              <div className="flex items-center gap-2.5 border-b border-border bg-secondary px-4 py-3">
                <span className="grid size-8 place-items-center rounded-lg bg-navy text-brass">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7Z"/><line x1="9" x2="15" y1="21" y2="21"/></svg>
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">AI Study Assistant</p>
                  <p className="text-[11px] text-muted-foreground">Tutor mode · Adaeze · JSS 2A</p>
                </div>
              </div>

              {/* Messages */}
              <div className="space-y-3 p-4 sm:p-5">
                {/* Student message */}
                <div className="flex justify-end">
                  <div className="max-w-[80%] rounded-2xl rounded-br-md bg-navy px-4 py-2.5 text-sm text-parchment">
                    Explain photosynthesis in a simple way.
                  </div>
                </div>

                {/* AI message */}
                <div className="flex gap-2.5">
                  <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-lg bg-navy text-brass">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7Z"/><line x1="9" x2="15" y1="21" y2="21"/></svg>
                  </span>
                  <div className="max-w-[85%] rounded-2xl rounded-tl-md border border-border bg-background px-4 py-3 text-sm leading-relaxed text-foreground">
                    <p>
                      <strong>Photosynthesis</strong> is how green plants make their own food.
                      They use <strong>sunlight</strong>, <strong>water</strong> (from the
                      roots) and <strong>carbon dioxide</strong> (from the air) to produce
                      glucose (sugar) and oxygen.
                    </p>
                    <p className="mt-2">
                      The green colour in leaves comes from <strong>chlorophyll</strong>,
                      which captures the sunlight. The oxygen the plant releases is what we
                      breathe.
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Want me to break this down further, or quiz you on it?
                    </p>
                  </div>
                </div>

                {/* Quick action buttons */}
                <div className="flex flex-wrap gap-1.5 pl-9">
                  {["Explain Simpler", "Give an Example", "Quiz Me"].map((a) => (
                    <span
                      key={a}
                      className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] text-foreground"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>

              {/* Composer bar */}
              <div className="border-t border-border bg-secondary/60 px-4 py-3">
                <div className="flex items-center gap-2 rounded-xl border border-border bg-card p-2">
                  <span className="grid size-7 place-items-center rounded-lg text-muted-foreground">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>
                  </span>
                  <span className="flex-1 text-xs text-muted-foreground">Ask anything…</span>
                  <span className="grid size-7 place-items-center rounded-lg bg-brass text-navy">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export default AIAssistantFeature;
