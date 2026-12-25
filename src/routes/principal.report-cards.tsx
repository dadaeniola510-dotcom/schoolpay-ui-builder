import { getReportCardsServer } from "@/lib/report-card.server";
import { printReportCard } from "@/lib/report-card-print";
import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { ClipboardCheck, ClipboardList, Send, Loader2, FileText } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { getSupabase } from "@/lib/supabase";
import { useAsync, useSubscriptionState } from "@/lib/supabase-data";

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

type DraftCard = {
  id: string;
  pupilId: string;
  pupilName: string;
  className: string | null;
  termName: string | null;
  headRemark: string | null;
  pdfUrl: string | null;
  termId: string | null;
};

type ScoreRow = {
  subject: string;
  ca: number;
  exam: number;
  grade: string | null;
};

function ReportCardsPage() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: subState } = useSubscriptionState(schoolId);

  const { data: drafts, loading, reload } = useAsync<DraftCard[]>(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("report_cards")
      .select("id, pupil_id, term_id, head_remark, pdf_url, pupils(first_name, last_name, classes(name)), terms(name)")
      .eq("school_id", schoolId)
      .eq("published", false)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row: any) => {
      const p = row.pupils ?? {};
      return {
        id: row.id,
        pupilId: row.pupil_id,
        pupilName: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "Pupil",
        className: p.classes?.name ?? null,
        termName: row.terms?.name ?? null,
        headRemark: row.head_remark,
        pdfUrl: row.pdf_url,
        termId: row.term_id ?? null,
      };
    });
  }, [schoolId]);

  const { data: published, reload: reloadPublished } = useAsync<DraftCard[]>(async () => {
    const sb = getSupabase();
    if (!sb || !schoolId) return [];
    const { data, error } = await sb
      .from("report_cards")
      .select("id, pupil_id, term_id, head_remark, pdf_url, pupils(first_name, last_name, classes(name)), terms(name)")
      .eq("school_id", schoolId)
      .eq("published", true)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row: any) => {
      const p = row.pupils ?? {};
      return {
        id: row.id,
        pupilId: row.pupil_id,
        pupilName: `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() || "Pupil",
        className: p.classes?.name ?? null,
        termName: row.terms?.name ?? null,
        headRemark: row.head_remark,
        pdfUrl: row.pdf_url,
        termId: row.term_id ?? null,
      };
    });
  }, [schoolId]);

  const [comments, setComments] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string>("");
  const [publishing, setPublishing] = useState(false);

  const selected = (drafts ?? []).find((c) => c.id === selectedId) ?? (drafts ?? [])[0] ?? null;

  const scores = useAsync<ScoreRow[]>(
    async () => {
      const sb = getSupabase();
      if (!sb || !selected) return [];
      const { data, error } = await sb
        .from("scores")
        .select("ca_score, exam_score, grade, subjects(name)")
        .eq("pupil_id", selected.pupilId)
        .match(selected.termId ? { term_id: selected.termId } : {});
      if (error) throw error;
      return (data ?? []).map((s: any) => ({
        subject: s.subjects?.name ?? "Subject",
        ca: s.ca_score ?? 0,
        exam: s.exam_score ?? 0,
        grade: s.grade,
      }));
    },
    [selected?.pupilId],
  ).data;

  const avg = useMemo(() => {
    if (!scores || scores.length === 0) return 0;
    const totals = scores.map((s) => s.ca + s.exam);
    return totals.reduce((a, b) => a + b, 0) / totals.length;
  }, [scores]);

  async function publish(id: string) {
    if (subState && !subState.canUseApp) {
      toast.error("Cannot publish report cards — subscription is suspended. Pay to restore access.");
      return;
    }
    const sb = getSupabase();
    if (!sb) return;
    setPublishing(true);
    const comment = comments[id]?.trim() ?? selected?.headRemark ?? "";
    const { error } = await sb
      .from("report_cards")
      .update({ published: true, head_remark: comment })
      .eq("id", id);
    setPublishing(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Report card published");
    setSelectedId("");
    reload();
    reloadPublished();
  }

  async function downloadPdf(pupilId: string, cardId: string) {
    const r = await getReportCardsServer({ data: { pupilId } }).catch(() => null);
    if (!r || !r.ok) {
      toast.error(r && !r.ok ? r.error : "Could not build the report card.");
      return;
    }
    const card = r.cards.find((x) => x.id === cardId);
    if (!card) {
      toast.error("Report card not found.");
      return;
    }
    toast("In the print window, choose “Save as PDF”.");
    printReportCard(card);
  }

  return (
    <div>
      <PageHeader
        title="Report Cards"
        description="Review draft report cards from teachers, add your comment, and publish."
      />

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading report cards…
        </div>
      ) : !drafts || drafts.length === 0 ? (
        <SectionCard title="Draft review queue">
          <EmptyState icon={ClipboardCheck} title="No drafts to review" description="Report cards teachers submit will appear here for your review." />
        </SectionCard>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          <SectionCard title="Draft review queue" description={`${drafts.length} awaiting review`}>
            <div className="space-y-2">
              {drafts.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={cn(
                    "w-full rounded-lg border px-3.5 py-3 text-left transition-colors",
                    (selected?.id === c.id) ? "border-gold bg-gold-soft" : "border-hairline hover:bg-secondary/60",
                  )}
                >
                  <div className="text-sm font-medium">{c.pupilName}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{c.className ?? "—"} · {c.termName ?? "—"}</div>
                </button>
              ))}
            </div>
          </SectionCard>

          <SectionCard title={selected ? selected.pupilName : "Select a report card"}>
            {selected ? (
              <div>
                {scores && scores.length > 0 ? (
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
                      {scores.map((s, i) => (
                        <TableRow key={i}>
                          <TableCell className="font-medium">{s.subject}</TableCell>
                          <TableCell className="numeric text-right">{s.ca}</TableCell>
                          <TableCell className="numeric text-right">{s.exam}</TableCell>
                          <TableCell className="numeric text-right font-medium">{s.ca + s.exam}</TableCell>
                          <TableCell>{s.grade ? <Pill tone="gold">{s.grade}</Pill> : "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <p className="py-4 text-sm text-muted-foreground">No scores recorded for this pupil yet.</p>
                )}

                <div className="mt-3 text-xs text-muted-foreground">Average: <span className="numeric font-medium">{avg.toFixed(1)}</span></div>

                <div className="mt-5">
                  <label className="text-xs font-medium uppercase tracking-[0.1em] text-muted-foreground">Principal's comment</label>
                  <Textarea
                    className="mt-2 min-h-24"
                    placeholder="Write a comment for this pupil's report card…"
                    value={comments[selected.id] ?? selected.headRemark ?? ""}
                    onChange={(e) => setComments((prev) => ({ ...prev, [selected.id]: e.target.value }))}
                  />
                </div>

                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <Button variant="outline" onClick={() => downloadPdf(selected.pupilId, selected.id)}>
                    <FileText className="mr-1.5 size-3.5" /> Preview / PDF
                  </Button>
                  <Button onClick={() => publish(selected.id)} disabled={publishing}>
                    {publishing ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Send className="mr-1.5 size-3.5" />}
                    Publish report card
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
          {!published || published.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Nothing published yet" description="Published report cards will appear here." />
          ) : (
            <div className="space-y-2">
              {published.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline px-3.5 py-3">
                  <div>
                    <div className="text-sm font-medium">{c.pupilName} · {c.className ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{c.termName ?? "—"}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => downloadPdf(c.pupilId, c.id)} className="text-xs text-foreground underline">
                      Download PDF
                    </button>
                    <Pill tone="emerald">Published</Pill>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
