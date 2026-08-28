import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { ClipboardCheck, ClipboardList, Send } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { GRADE_BOUNDARIES, REPORT_CARDS, type ReportCard } from "@/lib/mock/principal";

export const Route = createFileRoute("/principal/report-cards")({
  head: () => ({
    meta: [
      { title: "Report Cards — SchoolPay Lite" },
      { name: "description", content: "Review draft report cards, add comments, and publish to parents." },
      { property: "og:title", content: "Report Cards — SchoolPay Lite" },
      { property: "og:description", content: "Review draft report cards, add comments, and publish to parents." },
    ],
  }),
  component: ReportCardsPage,
});

function gradeFor(total: number) {
  return GRADE_BOUNDARIES.find((b) => total >= b.min && total <= b.max) ?? GRADE_BOUNDARIES[GRADE_BOUNDARIES.length - 1]!;
}

function average(card: ReportCard) {
  const totals = card.scores.map((s) => s.ca + s.exam);
  return totals.reduce((a, b) => a + b, 0) / totals.length;
}

type PublishedCard = ReportCard & { publishedAt: string };

function ReportCardsPage() {
  const [cards, setCards] = useState<ReportCard[]>(REPORT_CARDS.filter((c) => !c.published));
  const [published, setPublished] = useState<PublishedCard[]>(
    REPORT_CARDS.filter((c) => c.published).map((c) => ({ ...c, publishedAt: "2025-11-01" })),
  );
  const [comments, setComments] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string>(cards[0]?.id ?? "");

  const selected = cards.find((c) => c.id === selectedId) ?? null;

  const scored = useMemo(() => {
    if (!selected) return [];
    return selected.scores.map((s) => {
      const total = s.ca + s.exam;
      return { ...s, total, grade: gradeFor(total).grade };
    });
  }, [selected]);

  function publish(id: string) {
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    const comment = comments[id]?.trim() ?? card.principalComment;
    const updated: PublishedCard = { ...card, principalComment: comment, published: true, publishedAt: new Date().toISOString().slice(0, 10) };
    setCards((prev) => prev.filter((c) => c.id !== id));
    setPublished((prev) => [updated, ...prev]);
    if (selectedId === id) setSelectedId((cards.find((c) => c.id !== id)?.id) ?? "");
    toast.success(`Report card published for ${card.pupil}`);
  }

  function publishAll() {
    if (cards.length === 0) return;
    const now = new Date().toISOString().slice(0, 10);
    const updates: PublishedCard[] = cards.map((c) => ({
      ...c,
      principalComment: comments[c.id]?.trim() ?? c.principalComment,
      published: true,
      publishedAt: now,
    }));
    setPublished((prev) => [...updates, ...prev]);
    setCards([]);
    setSelectedId("");
    toast.success("All reviewed report cards published");
  }

  return (
    <div>
      <PageHeader
        title="Report Cards"
        description="Review draft report cards from teachers, add your comment, and publish."
        actions={
          cards.length > 0 ? (
            <Button size="sm" onClick={publishAll}>
              <Send className="mr-1 size-3.5" /> Publish all reviewed
            </Button>
          ) : undefined
        }
      />

      {cards.length === 0 ? (
        <SectionCard title="Draft review queue">
          <EmptyState icon={ClipboardCheck} title="Review queue is clear" description="All submitted report cards have been published." />
        </SectionCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <SectionCard title="Draft review queue" description={`${cards.length} awaiting review`}>
            <div className="space-y-2">
              {cards.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={cn(
                    "w-full rounded-lg border px-3.5 py-3 text-left transition-colors",
                    selectedId === c.id ? "border-gold bg-gold-soft" : "border-hairline hover:bg-secondary/60",
                  )}
                >
                  <div className="text-sm font-medium">{c.pupil}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{c.className} · {c.term}</div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{c.teacher}</span>
                    <span className="numeric font-medium">{average(c).toFixed(1)} avg</span>
                  </div>
                </button>
              ))}
            </div>
          </SectionCard>

          <SectionCard title={selected ? `${selected.pupil} — ${selected.className}` : "Select a report card"} {...(selected ? { description: `Submitted by ${selected.teacher}` } : {})}>
            {selected ? (
              <div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Subject</TableHead>
                      <TableHead className="text-right">CA</TableHead>
                      <TableHead className="text-right">Exam</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Grade</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scored.map((s) => (
                      <TableRow key={s.subject}>
                        <TableCell className="font-medium">{s.subject}</TableCell>
                        <TableCell className="numeric text-right">{s.ca}</TableCell>
                        <TableCell className="numeric text-right">{s.exam}</TableCell>
                        <TableCell className="numeric text-right font-medium">{s.total}</TableCell>
                        <TableCell><Pill tone="gold">{s.grade}</Pill></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <div className="mt-5">
                  <label className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">Principal's comment</label>
                  <Textarea
                    className="mt-2 min-h-24"
                    placeholder="Write a comment for this pupil's report card…"
                    value={comments[selected.id] ?? selected.principalComment}
                    onChange={(e) => setComments((prev) => ({ ...prev, [selected.id]: e.target.value }))}
                  />
                </div>

                <div className="mt-4 flex justify-end">
                  <Button onClick={() => publish(selected.id)}>
                    <Send className="mr-1.5 size-3.5" /> Publish report card
                  </Button>
                </div>
              </div>
            ) : (
              <EmptyState icon={ClipboardList} title="No report card selected" description="Choose a report card from the queue on the left." />
            )}
          </SectionCard>
        </div>
      )}

      <div className="mt-6">
        <SectionCard title="Published" description="Report cards already sent to parents.">
          {published.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Nothing published yet" description="Published report cards will appear here." />
          ) : (
            <div className="space-y-2">
              {published.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{c.pupil} · {c.className}</div>
                    <div className="text-xs text-muted-foreground">{c.term} · Published {c.publishedAt}</div>
                  </div>
                  <Pill tone="emerald">Published</Pill>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
