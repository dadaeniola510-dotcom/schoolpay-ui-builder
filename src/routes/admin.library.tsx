import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Library, UploadCloud, FileText, Pencil, FolderInput, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAllNotes, useAllPastQuestions } from "@/lib/supabase-data";
import { formatDate } from "@/lib/dashboard-utils";

export const Route = createFileRoute("/admin/library")({
  component: AdminLibrary,
  head: () => ({
    meta: [
      { title: "Shared Library — SchoolPay Lite Admin" },
      { name: "description", content: "Manage the cross-school library of notes and past questions." },
      { property: "og:title", content: "Shared Library — SchoolPay Lite Admin" },
      { property: "og:description", content: "Manage the cross-school library of notes and past questions." },
    ],
  }),
});

function AdminLibrary() {
  const [category, setCategory] = useState<"Notes" | "Past Questions">("Notes");
  const { data: notes, loading: notesLoading } = useAllNotes();
  const { data: pastQs, loading: pastLoading } = useAllPastQuestions();

  const visible = useMemo(() => {
    if (category === "Notes") return notes ?? [];
    return pastQs ?? [];
  }, [category, notes, pastQs]);

  const loading = category === "Notes" ? notesLoading : pastLoading;

  return (
    <div>
      <PageHeader
        title="Shared Library"
        description="Notes and past questions shared across every school on the platform."
      />

      <div className="space-y-4">
        <SectionCard>
          <div className="flex flex-col gap-4">
            <Tabs value={category} onValueChange={(v) => setCategory(v as typeof category)}>
              <TabsList>
                <TabsTrigger value="Notes">Notes</TabsTrigger>
                <TabsTrigger value="Past Questions">Past Questions</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-hairline bg-secondary/40 px-6 py-10 text-center">
              <UploadCloud className="size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Drag files here to upload</p>
              <p className="text-xs text-muted-foreground">PDF, DOCX, up to 20MB per file</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => toast("Upload flow coming soon.")}>
                Browse files
              </Button>
            </div>
          </div>
        </SectionCard>

        <SectionCard title={`${category} (${visible.length})`}>
          {loading ? (
            <p className="py-6 text-sm text-muted-foreground">Loading…</p>
          ) : visible.length === 0 ? (
            <EmptyState
              icon={Library}
              title={`No ${category.toLowerCase()} yet`}
              description="Uploaded files will appear here, organised by class and subject."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Subject</TableHead>
                  {category === "Past Questions" ? <TableHead>Year</TableHead> : null}
                  <TableHead>Uploaded</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((f: any) => (
                  <TableRow key={f.id}>
                    <TableCell className="flex items-center gap-2 font-medium">
                      <FileText className="size-4 text-muted-foreground" />
                      {f.title}
                    </TableCell>
                    <TableCell>{f.subject ?? "—"}</TableCell>
                    {category === "Past Questions" ? <TableCell>{f.year ?? "—"}</TableCell> : null}
                    <TableCell className="numeric text-muted-foreground">{formatDate((f.created_at ?? "").slice(0, 10))}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => toast("Rename (coming soon).")} title="Rename">
                          <Pencil className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => toast("Move (coming soon).")} title="Move">
                          <FolderInput className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => toast.success("File deleted.")} title="Delete">
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
