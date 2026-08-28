import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Library, UploadCloud, FileText, Pencil, FolderInput, Trash2 } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { libraryFilesSeed, type LibraryFile } from "@/lib/mock/admin";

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
  const [files, setFiles] = useState<LibraryFile[]>(libraryFilesSeed);

  const visible = useMemo(() => files.filter((f) => f.category === category), [files, category]);

  function remove(id: string) {
    setFiles((prev) => prev.filter((f) => f.id !== id));
    toast.success("File deleted from the shared library.");
  }
  function rename(id: string) {
    toast.success("File renamed (demo only).");
  }
  function move(id: string) {
    toast.success("File moved to a new folder (demo only).");
  }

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
              <p className="text-xs text-muted-foreground">PDF, DOCX, up to 20MB per file · sorted by class and subject</p>
              <Button variant="outline" size="sm" className="mt-2" onClick={() => toast("Upload flow is a visual preview in this pass.")}>
                Browse files
              </Button>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3", "Primary 1-6"].map((c) => (
                <Pill key={c} tone="slate">
                  {c}
                </Pill>
              ))}
            </div>
          </div>
        </SectionCard>

        <SectionCard title={`${category} (${visible.length})`}>
          {visible.length === 0 ? (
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
                  <TableHead>Class</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Uploaded by</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visible.map((f) => (
                  <TableRow key={f.id}>
                    <TableCell className="flex items-center gap-2 font-medium">
                      <FileText className="size-4 text-muted-foreground" />
                      {f.name}
                    </TableCell>
                    <TableCell>{f.class}</TableCell>
                    <TableCell>{f.subject}</TableCell>
                    <TableCell className="numeric">{f.size}</TableCell>
                    <TableCell>{f.uploadedBy}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => rename(f.id)} title="Rename">
                          <Pencil className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => move(f.id)} title="Move">
                          <FolderInput className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" onClick={() => remove(f.id)} title="Delete">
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
