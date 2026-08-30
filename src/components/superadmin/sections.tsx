import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  FileText,
  GripVertical,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

import {
  allSchools,
  auditActions,
  auditLog,
  confirmedPayments as seedConfirmed,
  homepageSections,
  libraryFiles,
  naira,
  pendingPayments as seedPending,
  pendingSchools,
  staffAccounts as seedStaff,
  subjects,
  type PaymentRow,
  type SchoolRow,
  type StaffAccount,
} from "./data";
import { Chip, DocThumb, EmptyState, Panel, SectionHeader, statusTone, tierTone } from "./shared";

const th = "px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const td = "px-4 py-3 text-sm text-foreground align-middle";
const rowBorder = "border-t border-border/70";

/* ------------------------------ Pending Approvals ------------------------------ */

export function PendingApprovals() {
  const [selectedId, setSelectedId] = useState(pendingSchools[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [zoomDoc, setZoomDoc] = useState<{ label: string; ref: string } | null>(null);
  const [tier, setTier] = useState("");
  const [reason, setReason] = useState("");
  const school = pendingSchools.find((s) => s.id === selectedId);

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Pending Approvals"
        description="Review submitted registrations, verify documents, then decide."
      />
      <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <Panel className="overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Queue · <span className="num">{pendingSchools.length}</span>
            </p>
          </div>
          {pendingSchools.length === 0 ? (
            <EmptyState title="Queue is clear" body="New school registrations will land here for review." />
          ) : (
            <ul className="max-h-[560px] overflow-y-auto">
              {pendingSchools.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setSelectedId(s.id)}
                    className={cn(
                      "w-full border-b border-border/70 px-4 py-3.5 text-left transition-colors hover:bg-parchment",
                      s.id === selectedId && "bg-parchment",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-foreground">{s.name}</p>
                      <Chip tone={statusTone(s.status)}>{s.status}</Chip>
                    </div>
                    <p className="num mt-1 text-xs text-muted-foreground">
                      {s.id} · {s.submitted}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {school ? (
          <Panel className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold">{school.name}</h2>
                <p className="num mt-1 text-xs text-muted-foreground">
                  {school.id} · submitted {school.submitted}
                </p>
              </div>
              <Chip tone={statusTone(school.status)}>{school.status}</Chip>
            </div>

            <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-border pt-5 sm:grid-cols-2">
              {[
                ["Owner", school.owner],
                ["Email", school.email],
                ["Phone", school.phone],
                ["State / LGA", `${school.state} · ${school.lga}`],
                ["Declared pupils", String(school.pupils)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt>
                  <dd className={cn("mt-0.5 text-sm text-foreground", k === "Declared pupils" && "num")}>{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-6 border-t border-border pt-5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Uploaded documents
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {school.docs.map((d) => (
                  <button
                    key={d.label}
                    onClick={() => setZoomDoc(d)}
                    className="h-36 transition-shadow hover:shadow-card"
                  >
                    <DocThumb label={d.label} sub={d.ref} />
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-6 border-t border-border pt-5">
              <Label htmlFor="call-notes" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Verification call notes
              </Label>
              <Textarea
                id="call-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Who you spoke to, what was confirmed, anything outstanding…"
                className="mt-2 min-h-28"
              />
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
              <Dialog>
                <DialogTrigger asChild>
                  <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
                    Approve
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Approve {school.name}</DialogTitle>
                    <DialogDescription>Select the pricing tier this school starts on.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-2">
                    <Label>Pricing tier</Label>
                    <Select value={tier} onValueChange={setTier}>
                      <SelectTrigger><SelectValue placeholder="Choose a tier" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="free">Free</SelectItem>
                        <SelectItem value="starter">Starter</SelectItem>
                        <SelectItem value="small">Small</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="large">Large</SelectItem>
                        <SelectItem value="custom">Custom</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <DialogFooter>
                    <Button
                      disabled={!tier}
                      className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90"
                    >
                      Confirm approval
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="outline">Approve Provisionally</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Approve {school.name} provisionally</DialogTitle>
                    <DialogDescription>
                      The school goes live immediately on a 90-day grace period and carries a grey
                      “Under Review” badge until documents are fully verified.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between rounded-xl border border-border bg-parchment px-4 py-3">
                      <span className="text-sm text-muted-foreground">Grace period ends</span>
                      <span className="num text-sm font-medium text-foreground">26 Nov 2026</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Chip tone="slate">Under Review</Chip>
                      <span className="text-xs text-muted-foreground">badge shown to parents</span>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline">Confirm provisional approval</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog>
                <DialogTrigger asChild>
                  <Button className="ml-auto bg-slate text-primary-foreground hover:bg-slate/90">Reject</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Reject {school.name}</DialogTitle>
                    <DialogDescription>A reason is required and is shared with the school.</DialogDescription>
                  </DialogHeader>
                  <Textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason for rejection"
                    className="min-h-28"
                  />
                  <DialogFooter>
                    <Button
                      disabled={reason.trim().length === 0}
                      className="bg-slate text-primary-foreground hover:bg-slate/90"
                    >
                      Confirm rejection
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </Panel>
        ) : (
          <Panel>
            <EmptyState title="Nothing selected" body="Pick a school from the queue to review its file." />
          </Panel>
        )}
      </div>

      <Dialog open={!!zoomDoc} onOpenChange={(o) => !o && setZoomDoc(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{zoomDoc?.label}</DialogTitle>
            <DialogDescription className="num">{zoomDoc?.ref}</DialogDescription>
          </DialogHeader>
          <div className="h-[420px]">
            <DocThumb label={zoomDoc?.label ?? ""} sub={zoomDoc?.ref ?? ""} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ---------------------------------- All Schools ---------------------------------- */

type SortKey = keyof Pick<SchoolRow, "name" | "status" | "tier" | "pupils" | "revenue">;

export function AllSchools() {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [tier, setTier] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [confirm, setConfirm] = useState<SchoolRow | null>(null);

  const rows = useMemo(() => {
    return allSchools
      .filter((s) => s.name.toLowerCase().includes(query.toLowerCase()))
      .filter((s) => status === "all" || s.status === status)
      .filter((s) => tier === "all" || s.tier === tier)
      .slice()
      .sort((a, b) => {
        const av = a[sort.key];
        const bv = b[sort.key];
        if (typeof av === "number" && typeof bv === "number") return (av - bv) * sort.dir;
        return String(av).localeCompare(String(bv)) * sort.dir;
      });
  }, [query, status, tier, sort]);

  const toggle = (key: SortKey) =>
    setSort((s) => ({ key, dir: s.key === key && s.dir === 1 ? -1 : 1 }));

  const SortTh = ({ k, label, right }: { k: SortKey; label: string; right?: boolean }) => (
    <th className={cn(th, right && "text-right")}>
      <button
        onClick={() => toggle(k)}
        className={cn("inline-flex items-center gap-1 hover:text-foreground", right && "flex-row-reverse")}
      >
        {label}
        {sort.key === k ? (
          sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
        ) : null}
      </button>
    </th>
  );

  return (
    <div className="animate-load-in">
      <SectionHeader title="All Schools" description="Every school on the platform, across all tiers." />
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <div className="relative min-w-56 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search schools"
              className="pl-9"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="Trial">Trial</SelectItem>
              <SelectItem value="Suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
          <Select value={tier} onValueChange={setTier}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tiers</SelectItem>
              <SelectItem value="Verified">Verified</SelectItem>
              <SelectItem value="Provisional">Provisional</SelectItem>
              <SelectItem value="Unverified">Unverified</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {rows.length === 0 ? (
          <EmptyState title="No schools match" body="Try a different search term or clear the filters." />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <SortTh k="name" label="Name" />
                <SortTh k="status" label="Status" />
                <SortTh k="tier" label="Verification" />
                <SortTh k="pupils" label="Pupils" right />
                <SortTh k="revenue" label="Revenue" right />
                <th className={cn(th, "text-right")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id} className={cn(rowBorder, "transition-colors hover:bg-parchment/70")}>
                  <td className={td}>
                    <p className="font-medium">{s.name}</p>
                    <p className="num text-xs text-muted-foreground">{s.id}</p>
                  </td>
                  <td className={td}><Chip tone={statusTone(s.status)}>{s.status}</Chip></td>
                  <td className={td}><Chip tone={tierTone(s.tier)}>{s.tier}</Chip></td>
                  <td className={cn(td, "num text-right")}>{s.pupils.toLocaleString()}</td>
                  <td className={cn(td, "num text-right")}>{naira(s.revenue)}</td>
                  <td className={cn(td, "text-right")}>
                    <Button variant="outline" size="sm" onClick={() => setConfirm(s)}>
                      {s.status === "Suspended" ? "Reactivate" : "Suspend"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirm?.status === "Suspended" ? "Reactivate" : "Suspend"} {confirm?.name}?
            </DialogTitle>
            <DialogDescription>
              {confirm?.status === "Suspended"
                ? "The school regains access to payments and records immediately."
                : "Staff and parents lose access until the school is reactivated."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button className="bg-slate text-primary-foreground hover:bg-slate/90" onClick={() => setConfirm(null)}>
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* -------------------------------- Platform Totals -------------------------------- */

export function PlatformTotals() {
  const [empty, setEmpty] = useState(false);

  const stats = empty
    ? [
        { label: "Total Schools", value: "0", trend: null },
        { label: "Total Pupils", value: "0", trend: null },
        { label: "Total Revenue", value: "₦0", trend: null },
        { label: "Active Trials", value: "0", trend: null },
      ]
    : [
        { label: "Total Schools", value: "38", trend: "+4 this month" },
        { label: "Total Pupils", value: "14,682", trend: "+812 this month" },
        { label: "Total Revenue", value: "₦92,410,500", trend: "+11.2%" },
        { label: "Active Trials", value: "7", trend: "+2 this week" },
      ];

  const founding = empty ? 0 : 9;
  const free = empty ? 0 : 6;

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Platform Totals"
        description="Everything moving through SchoolPay Lite, at a glance."
        action={
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Switch checked={empty} onCheckedChange={setEmpty} />
            Preview empty state
          </label>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <Panel key={s.label} className="p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.label}</p>
            <p className="num mt-3 text-2xl font-semibold text-foreground">{s.value}</p>
            {s.trend ? (
              <p className="mt-2 inline-flex items-center gap-1 text-xs text-deep-emerald">
                <ArrowUpRight className="h-3.5 w-3.5" />
                {s.trend}
              </p>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">No activity yet</p>
            )}
          </Panel>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {[
          { label: "Founding School Program", count: founding, total: 15 },
          { label: "Free Tier", count: free, total: 10 },
        ].map((p) => (
          <Panel key={p.label} className="p-5">
            <div className="flex items-center justify-between">
              <p className="font-display text-base font-semibold">{p.label}</p>
              <span className="num text-sm text-muted-foreground">
                {p.count}/{p.total} claimed
              </span>
            </div>
            <Progress value={(p.count / p.total) * 100} className="mt-4 h-2" />
            <p className="mt-3 text-sm text-muted-foreground">
              {p.count === 0
                ? "No places claimed yet — invite a school to get started."
                : `${p.total - p.count} places still open.`}
            </p>
          </Panel>
        ))}
      </div>
    </div>
  );
}

/* ----------------------------------- Audit Log ----------------------------------- */

export function AuditLog() {
  const [action, setAction] = useState("All actions");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const rows = auditLog.filter((r) => action === "All actions" || r.action === action);

  return (
    <div className="animate-load-in">
      <SectionHeader title="Audit Log" description="Every consequential action, newest first." />
      <Panel className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <Select value={action} onValueChange={setAction}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {auditActions.map((a) => (
                <SelectItem key={a} value={a}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="num w-40" />
            <span className="text-xs text-muted-foreground">to</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="num w-40" />
          </div>
        </div>
        {rows.length === 0 ? (
          <EmptyState title="No entries" body="Nothing was recorded for this filter or date range." />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Timestamp</th>
                <th className={th}>Actor</th>
                <th className={th}>Action</th>
                <th className={th}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className={rowBorder}>
                  <td className={cn(td, "num whitespace-nowrap text-muted-foreground")}>{r.ts}</td>
                  <td className={cn(td, "num")}>{r.actor}</td>
                  <td className={td}>{r.action}</td>
                  <td className={cn(td, "text-muted-foreground")}>{r.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

/* --------------------------------- Shared Library --------------------------------- */

function FileGrid({ files }: { files: { title: string; subject: string; date: string; type: string }[] }) {
  if (files.length === 0) {
    return <EmptyState title="Nothing here yet" body="Upload the first file to share it with every school." />;
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {files.map((f) => (
        <Panel key={f.title} className="p-4 transition-shadow hover:shadow-card">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-parchment p-2 text-brass-gold">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium leading-snug text-foreground">{f.title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Chip tone="navy">{f.subject}</Chip>
                <span className="num text-xs text-muted-foreground">{f.type} · {f.date}</span>
              </div>
            </div>
          </div>
        </Panel>
      ))}
    </div>
  );
}

export function SharedLibrary() {
  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Shared Library"
        description="Teaching material every school on the platform can pull from."
        action={
          <Dialog>
            <DialogTrigger asChild>
              <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
                <Upload className="mr-2 h-4 w-4" /> Upload New
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Upload to Shared Library</DialogTitle>
                <DialogDescription>Visible to every approved school.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="lib-title">Title</Label>
                  <Input id="lib-title" placeholder="e.g. JSS1 Mathematics — Term 2 Notes" />
                </div>
                <div className="space-y-2">
                  <Label>Subject</Label>
                  <Select>
                    <SelectTrigger><SelectValue placeholder="Choose a subject" /></SelectTrigger>
                    <SelectContent>
                      {subjects.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lib-file">File</Label>
                  <Input id="lib-file" type="file" />
                </div>
              </div>
              <DialogFooter>
                <Button className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">Upload</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />
      <Tabs defaultValue="notes">
        <TabsList>
          <TabsTrigger value="notes">Notes</TabsTrigger>
          <TabsTrigger value="past">Past Questions</TabsTrigger>
        </TabsList>
        <TabsContent value="notes" className="mt-5 animate-load-in">
          <FileGrid files={libraryFiles.notes} />
        </TabsContent>
        <TabsContent value="past" className="mt-5 animate-load-in">
          <FileGrid files={libraryFiles.past} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------- Homepage Templates ------------------------------- */

export function HomepageTemplates() {
  const [order, setOrder] = useState(homepageSections);

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = order.slice();
    [next[i], next[j]] = [next[j]!, next[i]!];
    setOrder(next);
  };

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Homepage Templates"
        description="Section order applied to every generated school homepage."
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Panel className="p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Section order</p>
          <ul className="mt-4 space-y-2">
            {order.map((s, i) => (
              <li
                key={s}
                className="flex items-center gap-3 rounded-xl border border-border bg-parchment px-3 py-2.5 transition-colors hover:bg-secondary"
              >
                <GripVertical className="h-4 w-4 text-slate" />
                <span className="num text-xs text-muted-foreground">{i + 1}</span>
                <span className="flex-1 text-sm font-medium">{s}</span>
                <Button variant="ghost" size="icon" onClick={() => move(i, -1)} aria-label={`Move ${s} up`}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => move(i, 1)} aria-label={`Move ${s} down`}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
          <Button className="mt-5 w-full bg-brass-gold text-accent-foreground hover:bg-brass-gold/90">
            Save template
          </Button>
        </Panel>

        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate/30" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate/30" />
            <span className="num ml-2 text-xs text-muted-foreground">preview · generic-school.schoolpay.ng</span>
          </div>
          <div className="max-h-[560px] space-y-3 overflow-y-auto bg-parchment p-4">
            {order.map((s) => (
              <div key={s} className="rounded-xl border border-border bg-card p-4">
                <p className="text-[11px] uppercase tracking-wide text-brass-gold">{s}</p>
                {s === "Hero" ? (
                  <>
                    <p className="mt-2 font-display text-xl font-semibold">Generic School, Lagos</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Excellence, character, and a place for every child.
                    </p>
                  </>
                ) : s === "Gallery" ? (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-16 rounded-lg bg-secondary" />
                    ))}
                  </div>
                ) : (
                  <div className="mt-3 space-y-1.5">
                    <div className="h-1.5 w-5/6 rounded-full bg-secondary" />
                    <div className="h-1.5 w-2/3 rounded-full bg-secondary" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ------------------------------ Subscription Payments ------------------------------ */

export function SubscriptionPayments() {
  const [pending, setPending] = useState<PaymentRow[]>(seedPending);
  const [confirmed, setConfirmed] = useState<PaymentRow[]>(seedConfirmed);

  const confirmOne = (row: PaymentRow) => {
    setPending((p) => p.filter((r) => r.id !== row.id));
    setConfirmed((c) => [row, ...c]);
  };

  return (
    <div className="animate-load-in">
      <SectionHeader title="Subscription Payments" description="Manual bank transfers awaiting confirmation." />

      <Panel className="overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Pending · <span className="num">{pending.length}</span>
          </p>
        </div>
        {pending.length === 0 ? (
          <EmptyState title="All caught up" body="Every submitted payment has been confirmed." />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>School</th>
                <th className={cn(th, "text-right")}>Amount</th>
                <th className={th}>Submitted</th>
                <th className={th}>Proof</th>
                <th className={cn(th, "text-right")}>Action</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((r) => (
                <tr key={r.id} className={rowBorder}>
                  <td className={td}>
                    <p className="font-medium">{r.school}</p>
                    <p className="num text-xs text-muted-foreground">{r.id}</p>
                  </td>
                  <td className={cn(td, "num text-right")}>{naira(r.amount)}</td>
                  <td className={cn(td, "num text-muted-foreground")}>{r.submitted}</td>
                  <td className={td}>
                    <div className="h-14 w-20"><DocThumb label="Proof" sub={r.ref} /></div>
                  </td>
                  <td className={cn(td, "text-right")}>
                    <Button
                      size="sm"
                      className="bg-deep-emerald text-primary-foreground hover:bg-deep-emerald/90"
                      onClick={() => confirmOne(r)}
                    >
                      <Check className="mr-1.5 h-4 w-4" /> Confirm
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <h2 className="mt-8 mb-3 font-display text-lg font-semibold">Recently Confirmed</h2>
      <Panel className="overflow-hidden">
        {confirmed.length === 0 ? (
          <EmptyState title="No confirmations yet" body="Payments you confirm above appear here." />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>School</th>
                <th className={cn(th, "text-right")}>Amount</th>
                <th className={th}>Reference</th>
                <th className={cn(th, "text-right")}>Status</th>
              </tr>
            </thead>
            <tbody>
              {confirmed.map((r) => (
                <tr key={r.id} className={rowBorder}>
                  <td className={td}>{r.school}</td>
                  <td className={cn(td, "num text-right")}>{naira(r.amount)}</td>
                  <td className={cn(td, "num text-muted-foreground")}>{r.ref}</td>
                  <td className={cn(td, "text-right")}><Chip tone="emerald">Confirmed</Chip></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
}

/* ----------------------- Manage Staff Accounts (Super Admin only) ----------------------- */

export function ManageStaff() {
  const [staff, setStaff] = useState<StaffAccount[]>(seedStaff);
  const [editing, setEditing] = useState<StaffAccount | null>(null);
  const [removing, setRemoving] = useState<StaffAccount | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="animate-load-in">
      <SectionHeader
        title="Manage Staff Accounts"
        description="Platform staff with Admin or Super Admin access. Super Admin only."
        action={
          <Button
            className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90"
            onClick={() => setCreating(true)}
          >
            <Plus className="mr-2 h-4 w-4" /> Create Admin/Super Admin
          </Button>
        }
      />

      <Panel className="overflow-hidden">
        {staff.length === 0 ? (
          <EmptyState title="No staff accounts" body="Create the first platform account to get started." />
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Email</th>
                <th className={th}>Role</th>
                <th className={th}>Date added</th>
                <th className={cn(th, "text-right")}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id} className={rowBorder}>
                  <td className={cn(td, "font-medium")}>{s.name}</td>
                  <td className={cn(td, "num text-muted-foreground")}>{s.email}</td>
                  <td className={td}>
                    <Chip tone={s.role === "Super Admin" ? "gold" : "navy"}>{s.role}</Chip>
                  </td>
                  <td className={cn(td, "num text-muted-foreground")}>{s.added}</td>
                  <td className={cn(td, "text-right")}>
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(s)}>
                        <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-slate hover:bg-slate/10 hover:text-slate"
                        onClick={() => setRemoving(s)}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create staff account</DialogTitle>
            <DialogDescription>They receive an invitation to set a password.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-name">Full name</Label>
              <Input id="new-name" placeholder="e.g. Chidi Nwankwo" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-email">Email</Label>
              <Input id="new-email" type="email" placeholder="name@schoolpay" />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <RadioGroup defaultValue="Admin" className="flex gap-4">
                {["Admin", "Super Admin"].map((r) => (
                  <label key={r} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                    <RadioGroupItem value={r} id={`role-${r}`} />
                    {r}
                  </label>
                ))}
              </RadioGroup>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
            <Button
              className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90"
              onClick={() => setCreating(false)}
            >
              Create account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit {editing?.name}</DialogTitle>
            <DialogDescription>Changes apply the next time they sign in.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Full name</Label>
              <Input id="edit-name" defaultValue={editing?.name} key={`n-${editing?.id}`} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-email">Email</Label>
              <Input id="edit-email" defaultValue={editing?.email} key={`e-${editing?.id}`} />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <RadioGroup defaultValue={editing?.role ?? "Admin"} className="flex gap-4" key={`r-${editing?.id}`}>
                {["Admin", "Super Admin"].map((r) => (
                  <label key={r} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm">
                    <RadioGroupItem value={r} id={`edit-role-${r}`} />
                    {r}
                  </label>
                ))}
              </RadioGroup>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button
              className="bg-brass-gold text-accent-foreground hover:bg-brass-gold/90"
              onClick={() => setEditing(null)}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removing?.name}?</DialogTitle>
            <DialogDescription>
              Their access ends immediately. Past audit log entries are kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button
              className="bg-slate text-primary-foreground hover:bg-slate/90"
              onClick={() => {
                setStaff((s) => s.filter((x) => x.id !== removing?.id));
                setRemoving(null);
              }}
            >
              Remove account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
