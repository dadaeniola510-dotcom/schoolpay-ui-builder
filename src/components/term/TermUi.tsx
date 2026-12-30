import { useCallback, useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { getCurrentTermServer, setCurrentTermServer, type CurrentTerm } from "@/lib/term.server";

const NAMES = ["First Term", "Second Term", "Third Term"];

function useCurrentTerm() {
  const [term, setTerm] = useState<CurrentTerm | null>(null);
  const [canSet, setCanSet] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    const r = await getCurrentTermServer().catch(() => null);
    if (r && r.ok) {
      setTerm(r.term);
      setCanSet(r.canSet);
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    void reload();
    const h = () => void reload();
    window.addEventListener("term-changed", h);
    return () => window.removeEventListener("term-changed", h);
  }, [reload]);
  return { term, canSet, loaded, reload };
}

/** Small pill every role sees: "First Term · 2026/27". */
export function TermPill({ className, compact }: { className?: string; compact?: boolean }) {
  const { term, loaded } = useCurrentTerm();
  if (!loaded) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-hairline bg-card px-3 py-1.5 text-xs font-medium shadow-sm",
        compact && "px-2.5 py-1 text-[11px]",
        className,
      )}
      title="Current term"
    >
      <CalendarDays className={cn("size-3.5 text-gold", compact && "hidden min-[400px]:block")} />
      {term
        ? compact
          ? `${term.name.replace(/ term$/i, "")} · ${term.session}`
          : `${term.name} · ${term.session}`
        : "Term not set"}
    </span>
  );
}

function defaultSession() {
  const d = new Date();
  const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; // sessions start around September
  return `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
}

/** Owner / school-wide principal sets the current term here. */
export function CurrentTermCard() {
  const { term, canSet, loaded, reload } = useCurrentTerm();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(NAMES[0]!);
  const [session, setSession] = useState(defaultSession());
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (term) {
      setName(term.name);
      setSession(term.session);
      setStartsOn(term.startsOn ?? "");
      setEndsOn(term.endsOn ?? "");
    }
  }, [term?.id]);

  if (!loaded) return null;

  async function save() {
    setBusy(true);
    const r = await setCurrentTermServer({ data: { name, session, startsOn, endsOn } }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return toast.error(r && !r.ok ? r.error : "Could not save the term.");
    toast.success(`${name} ${session} is now the current term`);
    setEditing(false);
    await reload();
    window.dispatchEvent(new Event("term-changed"));
  }

  const showForm = canSet && (editing || !term);

  return (
    <div className={cn("rounded-2xl border bg-card p-4 sm:p-5", term ? "border-hairline" : "border-gold/60 bg-gold/5")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-gold/15 text-gold">
            <CalendarDays className="size-5" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Current term</p>
            <p className="font-display text-lg font-semibold">{term ? `${term.name} · ${term.session}` : "Not set yet"}</p>
          </div>
        </div>
        {canSet && term && !editing ? (
          <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
            Change term
          </Button>
        ) : null}
      </div>

      {!term && !canSet ? <p className="mt-3 text-sm text-muted-foreground">The principal hasn't set the term yet.</p> : null}
      {!term && canSet ? (
        <p className="mt-3 text-sm">Set the term so teachers can enter scores and everyone sees which term the school is in.</p>
      ) : null}

      {showForm ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Term</Label>
            <select
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {NAMES.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label>Session</Label>
            <Input value={session} onChange={(e) => setSession(e.target.value)} placeholder="2026/27" />
          </div>
          <div className="space-y-1.5">
            <Label>Starts (used to count school days)</Label>
            <Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Ends</Label>
            <Input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <Button onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Set as current term"}
            </Button>
            {term ? (
              <Button variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            ) : null}
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            Scores, report cards and fee structures follow this term. Earlier terms keep their records.
          </p>
        </div>
      ) : null}
    </div>
  );
}
