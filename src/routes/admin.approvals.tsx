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
import { useApp, type School } from "@/lib/app-state";
import { PRICING_TIERS, type PricingTier } from "@/lib/pricing";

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

function AdminApprovals() {
  const { schools, approveSchool, rejectSchool } = useApp();
  const queue = schools.filter(
    (s) => s.registrationStatus === "pending" || s.registrationStatus === "provisional",
  );

  const [selectedId, setSelectedId] = useState<string | null>(queue[0]?.id ?? null);
  const [notes, setNotes] = useState("");
  const [tier, setTier] = useState<PricingTier>("Starter");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  const selected = queue.find((s) => s.id === selectedId) ?? queue[0] ?? null;

  function reset() {
    setNotes("");
    setRejectReason("");
    setRejectOpen(false);
    setSelectedId((queue.find((s) => s.id !== selected?.id) ?? null)?.id ?? null);
  }

  function approve(decision: "approved" | "provisional") {
    if (!selected) return;
    const chosenTier = selected.selectedTierAtRegistration === "Free" ? "Free" : tier;
    approveSchool(selected.id, decision, chosenTier, notes.trim() || undefined);
    toast.success(
      decision === "approved"
        ? `${selected.name} approved as ${chosenTier} tier — fully verified.`
        : `${selected.name} approved provisionally (${chosenTier}).`,
    );
    reset();
  }

  function reject() {
    if (!selected || !rejectReason.trim()) {
      toast.error("A rejection reason is required.");
      return;
    }
    rejectSchool(selected.id, rejectReason.trim(), notes.trim() || undefined);
    toast.success(`${selected.name} rejected.`);
    reset();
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
                      s.id === selected?.id ? "bg-gold-soft/60" : "hover:bg-secondary/60",
                    )}
                  >
                    <span className="text-sm font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {s.state} · submitted {s.submittedAt}
                      {s.selectedTierAtRegistration === "Free" ? " · Free tier" : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </SectionCard>

          {selected ? (
            <ApprovalDetail
              school={selected}
              notes={notes}
              setNotes={setNotes}
              tier={tier}
              setTier={setTier}
              onApprove={() => approve("approved")}
              onProvisional={() => approve("provisional")}
              onReject={() => setRejectOpen(true)}
            />
          ) : null}
        </div>
      )}

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display">Reject {selected?.name}</DialogTitle>
            <DialogDescription>
              The school will be marked not approved. A reason is required so the owner knows what
              to fix before reapplying.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g. The CAC number could not be matched to the school name on file."
            className="min-h-[100px]"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={reject}>
              Reject application
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ApprovalDetail({
  school,
  notes,
  setNotes,
  tier,
  setTier,
  onApprove,
  onProvisional,
  onReject,
}: {
  school: School;
  notes: string;
  setNotes: (v: string) => void;
  tier: PricingTier;
  setTier: (v: PricingTier) => void;
  onApprove: () => void;
  onProvisional: () => void;
  onReject: () => void;
}) {
  const isFree = school.selectedTierAtRegistration === "Free";

  return (
    <div className="space-y-4">
      <SectionCard
        title={school.name}
        description={`Submitted ${school.submittedAt}`}
        actions={<Pill tone="slate">{school.registrationStatus === "provisional" ? "Provisional" : "Pending review"}</Pill>}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoRow icon={MapPin} label="Address" value={`${school.address}, ${school.state} State`} />
          <InfoRow icon={Building2} label="Proprietor" value={school.proprietor} />
          <InfoRow icon={Users} label="Pupil estimate" value={<span className="numeric">{school.pupilEstimate.toLocaleString("en-NG")}</span>} />
          <InfoRow icon={FileText} label="CAC number" value={<span className="numeric">{school.cacNumber || "—"}</span>} />
          <InfoRow icon={Phone} label="Phone" value={<span className="numeric">{school.phone}</span>} />
          <InfoRow icon={Mail} label="Email" value={school.email} />
        </div>
      </SectionCard>

      <SectionCard title="Uploaded documents">
        {isFree || school.documents.length === 0 ? (
          <div className="rounded-lg border border-dashed border-hairline bg-secondary/40 px-4 py-6 text-center text-sm text-muted-foreground">
            {isFree
              ? "Free-tier application — no verification documents required."
              : "No documents uploaded."}
          </div>
        ) : (
          <ul className="divide-y divide-hairline">
            {school.documents.map((doc) => (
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
        )}
      </SectionCard>

      <SectionCard title="Verification call notes" description="Record what was discussed on the verification call.">
        <Textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Spoke with the proprietor, confirmed physical address and pupil count matches submission..."
          className="min-h-[100px]"
        />
      </SectionCard>

      <SectionCard title="Decision" description={isFree ? "Confirm the Free tier, then approve." : "Choose a pricing tier before approving, then take action."}>
        <div className="flex flex-wrap items-end gap-4">
          {!isFree ? (
            <div className="w-48">
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Pricing tier</label>
              <Select value={tier} onValueChange={(v) => setTier(v as PricingTier)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRICING_TIERS.map((t) => (
                    <SelectItem key={t.name} value={t.name}>
                      {t.name}
                    </SelectItem>
                  ))}
                  <SelectItem value="Custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button className="bg-gold text-gold-foreground hover:bg-gold/90" onClick={onApprove}>
              <VerifiedBadge size={16} tone="navy" className="mr-1.5" />
              Approve
            </Button>
            <Button variant="outline" onClick={onProvisional}>
              Approve provisionally
            </Button>
            <Button variant="destructive" onClick={onReject}>
              Reject
            </Button>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 size-4 text-muted-foreground" />
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
        <p className="mt-0.5 text-sm text-foreground">{value}</p>
      </div>
    </div>
  );
}
