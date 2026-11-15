import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Library, UploadCloud, FileText, Pencil, FolderInput, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSharedLibraryFiles } from "@/lib/supabase-data";
import { uploadSharedLibraryFileServer } from "@/lib/shared-library.server";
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
  const { data: files, loading } = useSharedLibraryFiles();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const kind = category === "Notes" ? "note" : "past_question";
  const visible = useMemo(
    () => (files ?? []).filter((file) => file.kind === kind),
    [files, kind],
  );

  const uploadFile = async (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Each file must be 25 MB or smaller.");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["pdf", "doc", "docx"].includes(ext)) {
      toast.error("Please choose a PDF or Word document.");
      return;
    }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
        reader.onerror = () => reject(new Error("Could not read the selected file."));
        reader.readAsDataURL(file);
      });
      const title = file.name.replace(/\.[^.]+$/, "");
      const subject = window.prompt("Subject (optional):", "")?.trim() || undefined;
      const yearText = kind === "past_question" ? window.prompt("Exam year (optional):", "") : null;
      const year = yearText?.trim() ? Number(yearText) : undefined;
      if (yearText?.trim() && (!Number.isInteger(year) || year! < 1950 || year! > new Date().getFullYear() + 1)) {
        toast.error("Enter a valid exam year.");
        return;
      }
      const result = await uploadSharedLibraryFileServer({
        data: { kind, title, subject, year, fileName: file.name, fileBase64: base64 },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${category === "Notes" ? "Note" : "Past question"} uploaded to the shared library.`);
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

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

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files?.[0]; if (file) void uploadFile(file); }}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-hairline bg-secondary/40 px-6 py-10 text-center"
            >
              <UploadCloud className="size-6 text-muted-foreground" />
              <p className="text-sm font-medium">Drag files here to upload</p>
              <p className="text-xs text-muted-foreground">PDF, DOCX, up to 20MB per file</p>
              <input ref={inputRef} type="file" accept=".pdf,.doc,.docx" className="hidden"
                onChange={(e) => { const file = e.target.files?.[0]; if (file) void uploadFile(file); }} />
              <Button variant="outline" size="sm" className="mt-2" disabled={uploading}
                onClick={() => inputRef.current?.click()}>
                {uploading ? "Uploading…" : "Browse files"}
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
                      <a href={f.file_url} target="_blank" rel="noreferrer" className="hover:underline">{f.title}</a>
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
