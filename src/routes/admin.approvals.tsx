import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  FileText,
  Download,
  Eye,
  Building2,
  Phone,
  Mail,
  Users,
  MapPin,
} from "lucide-react";

import { PageHeader } from "@/components/dashboard/DashboardShell";
import { SectionCard, EmptyState, Pill } from "@/components/dashboard/primitives";
import { VerifiedBadge } from "@/components/brand/VerifiedBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { pendingSchoolsSeed, type PendingSchool, type PricingTier } from "@/lib/mock/admin";

export const Route = createFileRoute("/admin/approvals")({
  component: AdminApprovals,
  head: () => ({
    meta: [
      { title: "Pending Approvals — SchoolPay Lite Admin" },
      { name: "description", content: "Review and decide on schools awaiting approval on SchoolPay Lite." },
      { property: "og:title", content: "Pending Approvals — SchoolPay Lite Admin" },
      { property: "og:description", content: "Review and decide on schools awaiting approval on SchoolPay Lite." },
    ],
  }),
});

const tiers: PricingTier[] = ["Free", "Starter", "Small", "Medium", "Large", "Custom"];

function AdminApprovals() {
  const [queue, setQueue] = useState<PendingSchool[]>(pendingSchoolsSeed);
  const [selectedId, setSelectedId] = useState<string | null>(pendingSchoolsSeed[0]?.id ?? null);
  const [notes, setNotes] = useState("");
  const [tier, setTier] = useState<PricingTier>("Starter");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const selected = queue.find((s) => s.id === selectedId) ?? null;

  function resolve(id: string, message: string) {
    setQueue((prev) => {
      const next = prev.filter((s) => s.id !== id);
      setSelectedId(next[0]?.id ?? null);
      return next;
    });
    setNotes("");
    setRejectReason("");
    setRejectOpen(false);
    toast.success(message);
  }

  return (
    <div>
      <PageHeader
        title="Pending Approvals"
        description="Review school submissions and decide their verification outcome."
      />

      {queue.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Approvals queue is clear"
          description="Every submitted school has been reviewed. New submissions will appear here as they arrive."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <SectionCard title={`Queue (${queue.length})`} className="lg:sticky lg:top-6 lg:h-fit">
            <ul className="-mx-5 -my-5 divide-y divide-hairline">
              {queue.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setSelectedId(s.id)}
                    className={cn(
                      "flex w-full flex-col items-start gap-1 px-5 py-3.5 text-left transition-colors",
                      s.id === selectedId ? "bg-gold-soft/60" : "hover:bg-secondary/60",
                    )}
                  >
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{s.state} · submitted {s.submittedAt}</span>
                  </button>
                </li>
              ))}
            </ul>
          </SectionCard>

          {selected ? (
            <div className="space-y-4">
              <SectionCard
                title={selected.name}
                description={`Submitted ${selected.submittedAt}`}
                actions={<Pill tone="slate">Pending review</Pill>}
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <InfoRow icon={MapPin} label="Address" value={`${selected.address}, ${selected.state} State`} />
                  <InfoRow icon={Building2} label="Proprietor" value={selected.proprietor} />
                  <InfoRow icon={Users} label="Pupil estimate" value={<span className="numeric">{selected.pupilEstimate.toLocaleString("en-NG")}</span>} />
                  <InfoRow icon={FileText} label="CAC number" value={<span className="numeric">{selected.cacNumber}</span>} />
                  <InfoRow icon={Phone} label="Phone" value={<span className="numeric">{selected.phone}</span>} />
                  <InfoRow icon={Mail} label="Email" value={selected.email} />
                </div>
              </SectionCard>

              <SectionCard title="Uploaded documents">
                <ul className="divide-y divide-hairline">
                  {selected.documents.map((doc) => (
                    <li key={doc.name} className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-2.5">
                        <FileText className="size-4 text-muted-foreground" />
                        <div>
                          <p className="text-sm">{doc.name}</p>
                          <p className="text-xs text-muted-foreground">{doc.type}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button size="icon" variant="ghost" className="size-8" title="View">
                          <Eye className="size-4" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-8" title="Download">
                          <Download className="size-4" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </SectionCard>

              <SectionCard title="Verification call notes" description="Record what was discussed on the verification call.">
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Spoke with the proprietor, confirmed physical address and pupil count matches submission..."
                  className="min-h-[100px]"
                />
              </SectionCard>

              <SectionCard title="Decision" description="Choose a pricing tier before approving, then take action.">
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-48">
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Pricing tier</label>
                    <Select value={tier} onValueChange={(v) => setTier(v as PricingTier)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {tiers.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      className="bg-gold text-gold-foreground hover:bg-gold/90"
                      onClick={() =>
                        resolve(selected.id, `${selected.name} approved as ${tier} tier — fully verified.`)
                      }
                    >
                      <VerifiedBadge size={16} tone="navy" className="mr-1.5" />
                      Approve
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() =>
                        resolve(selected.id, `${selected.name} approved provisionally — 90-day grace period started.`)
                      }
                    >
                      Approve provisionally
                    </Button>
                    <Button variant="destructive" onClick={() => setRejectOpen(true)}>
                      Reject
                    </Button>
                  </div>
                </div>
              </SectionCard>
            </div>
          ) : null}
        </div>
      )}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {selected?.name}</DialogTitle>
            <DialogDescription>
              This will remove the school from the queue. A reason is required for the record.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. Could not verify physical address; CAC number does not match records."
            className="min-h-[100px]"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={rejectReason.trim().length === 0}
              onClick={() => selected && resolve(selected.id, `${selected.name} rejected.`)}
            >
              Confirm rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-sm">{value}</p>
      </div>
    </div>
  );
}
