/**
 * Shared class-management UI for Owners and Principals.
 *
 * - Create a class (name + campus selector when 2+ campuses exist)
 * - Rename a class (inline edit)
 * - Archive a class (soft delete, blocked if pupils are enrolled)
 *
 * Principals with a campus assignment are restricted to their campus:
 * the campus selector is hidden and new classes are created on their campus.
 */
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { School, Plus, Pencil, Archive, ArchiveRestore, Trash2, Check, X } from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth-context";
import { useClasses, useCampuses, type ClassRow, type CampusRow } from "@/lib/supabase-data";
import {
  createClassServer,
  renameClassServer,
  archiveClassServer,
  listArchivedClassesServer,
  restoreClassServer,
  deleteClassServer,
} from "@/lib/classes-management.server";

function campusName(campuses: CampusRow[], campusId: string | null): string {
  if (!campusId) return "—";
  return campuses.find((c) => c.id === campusId)?.name ?? "—";
}

export function ClassesManager() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const role = session?.role ?? "";
  const userCampusId = session?.campusId ?? null;

  const { data: classes, loading, reload } = useClasses(schoolId);
  const { data: campuses } = useCampuses(schoolId);

  const campusList = campuses ?? [];
  const classList = classes ?? [];

  // Campus selector visibility:
  // - Principal with campus_id: hidden (fixed to their campus)
  // - Owner or school-wide principal: shown only if 2+ campuses
  const isCampusLocked = role === "principal" && !!userCampusId;
  const showCampusSelector = !isCampusLocked && campusList.length > 1;

  // Default campus for new classes
  const defaultCampusId = isCampusLocked
    ? userCampusId
    : campusList.length === 1
      ? campusList[0]?.id ?? null
      : campusList.length > 1
        ? campusList.find((c) => c.is_main_campus)?.id ?? campusList[0]?.id ?? null
        : null;

  const [name, setName] = useState("");
  const [campusId, setCampusId] = useState<string>(defaultCampusId ?? "");
  const [saving, setSaving] = useState(false);

  // Inline rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  async function addClass() {
    if (!name.trim()) {
      toast.error("Enter a class name.");
      return;
    }
    if (!schoolId) return;
    setSaving(true);
    const result = await createClassServer({
      data: {
        schoolId,
        name: name.trim(),
        campusId: showCampusSelector ? campusId || null : defaultCampusId,
      },
    });
    setSaving(false);
    if (!result.ok) {
      toast.error("Could not create class", { description: result.error });
      return;
    }
    toast.success("Class added", { description: result.class.name });
    setName("");
    reload();
  }

  function startRename(c: ClassRow) {
    setEditingId(c.id);
    setEditName(c.name);
  }

  function cancelRename() {
    setEditingId(null);
    setEditName("");
  }

  async function saveRename(classId: string) {
    if (!editName.trim() || !schoolId) return;
    const result = await renameClassServer({
      data: { schoolId, classId, name: editName.trim() },
    });
    if (!result.ok) {
      toast.error("Could not rename class", { description: result.error });
      return;
    }
    toast.success("Class renamed");
    setEditingId(null);
    setEditName("");
    reload();
  }

  const [archived, setArchived] = useState<{ id: string; name: string; campus_id: string | null }[]>([]);
  const loadArchived = useCallback(async () => {
    if (!schoolId) return;
    const r = await listArchivedClassesServer({ data: { schoolId } });
    if (r.ok) setArchived(r.classes);
  }, [schoolId]);
  useEffect(() => {
    loadArchived();
  }, [loadArchived]);

  async function restoreClass(id: string, name: string) {
    if (!schoolId) return;
    const r = await restoreClassServer({ data: { schoolId, classId: id } });
    if (!r.ok) return toast.error("Could not restore class", { description: r.error });
    toast.success("Class restored", { description: name });
    reload();
    loadArchived();
  }

  async function deleteClass(id: string, name: string) {
    if (!schoolId) return;
    if (!confirm(`Permanently delete "${name}"? This cannot be undone.`)) return;
    const r = await deleteClassServer({ data: { schoolId, classId: id } });
    if (!r.ok) return toast.error("Could not delete class", { description: r.error });
    toast.success("Class deleted", { description: name });
    loadArchived();
  }

  async function archiveClass(c: ClassRow) {
    if (!schoolId) return;
    const result = await archiveClassServer({
      data: { schoolId, classId: c.id },
    });
    if (!result.ok) {
      toast.error("Could not archive class", { description: result.error });
      return;
    }
    toast.success("Class archived", { description: c.name });
    reload();
    loadArchived();
  }

  return (
    <div>
      <PageHeader
        title="Classes"
        description="Create and manage classes for your school. Classes are scoped to a campus when your school has multiple campuses."
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        {/* Create form */}
        <SectionCard
          title="Add a class"
          description={
            isCampusLocked
              ? `New classes are created on your campus (${campusName(campusList, userCampusId)}).`
              : "Name the class and select a campus if your school has more than one."
          }
        >
          <div className="grid gap-4">
            <div>
              <Label htmlFor="class-name" className="text-xs text-muted-foreground">
                Class name
              </Label>
              <Input
                id="class-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Primary 5"
                className="mt-2"
                onKeyDown={(e) => {
                  if (e.key === "Enter") addClass();
                }}
              />
            </div>

            {showCampusSelector && (
              <div>
                <Label htmlFor="class-campus" className="text-xs text-muted-foreground">
                  Campus
                </Label>
                <Select value={campusId} onValueChange={setCampusId}>
                  <SelectTrigger id="class-campus" className="mt-2">
                    <SelectValue placeholder="Select campus" />
                  </SelectTrigger>
                  <SelectContent>
                    {campusList.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name} {c.is_main_campus ? "(Main)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <Button onClick={addClass} disabled={saving} className="w-full">
              <Plus className="size-4" /> {saving ? "Adding…" : "Add class"}
            </Button>
          </div>
        </SectionCard>

        {/* Class list */}
        <SectionCard
          title="Your classes"
          description={
            campusList.length > 1
              ? "All active classes, grouped by campus."
              : "All active classes at your school."
          }
        >
          {loading ? (
            <div className="py-6 text-sm text-muted-foreground">Loading…</div>
          ) : classList.length === 0 ? (
            <EmptyState
              icon={School}
              title="No classes yet"
              description="Add your first class on the left. Classes are needed before you can enrol pupils or assign teachers."
            />
          ) : (
            <div className="grid gap-2">
              {classList.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-secondary/30 px-4 py-3"
                >
                  {/* Name (or inline edit) */}
                  {editingId === c.id ? (
                    <div className="flex flex-1 items-center gap-2">
                      <Input
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="h-8"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveRename(c.id);
                          if (e.key === "Escape") cancelRename();
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => saveRename(c.id)}
                        aria-label="Save rename"
                      >
                        <Check className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={cancelRename}
                        aria-label="Cancel rename"
                      >
                        <X className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{c.name}</p>
                      {campusList.length > 1 && (
                        <Pill tone={campusList.find((cm) => cm.id === c.campus_id)?.is_main_campus ? "navy" : "slate"}>
                          {campusName(campusList, c.campus_id)}
                        </Pill>
                      )}
                    </div>
                  )}

                  {/* Actions (hidden during rename) */}
                  {editingId !== c.id && (
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-foreground"
                        onClick={() => startRename(c)}
                        aria-label={`Rename ${c.name}`}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => archiveClass(c)}
                        aria-label={`Archive ${c.name}`}
                      >
                        <Archive className="size-4" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {archived.length > 0 && (
        <div className="mt-5">
          <SectionCard title="Archived classes" description="Restore a class to use it again, or delete it for good (only possible when it has no pupils or records).">
            <div className="grid gap-2">
              {archived.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-secondary/30 px-4 py-3">
                  <p className="min-w-0 truncate text-sm font-medium text-foreground">{c.name}</p>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => restoreClass(c.id, c.name)}>
                      <ArchiveRestore className="size-4" /> Restore
                    </Button>
                    <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => deleteClass(c.id, c.name)} aria-label={`Delete ${c.name}`}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}
    </div>
  );
}
