/**
 * School Structure & Leadership — visual diagram + configuration.
 *
 * Shows the agreed leadership hierarchy for the school, adapting to the
 * configured school type (primary, secondary, combined). If the school type
 * is not yet configured, shows a "proposed structure" placeholder.
 *
 * Also shows the Multi-Campus Management ON/OFF switch.
 *
 * IMPORTANT: The diagram represents the INTENDED OPERATIONAL STRUCTURE,
 * not a replacement for authorization rules. The School Manager role is
 * NOT automatically superior in database permissions and cannot override
 * the Owner. RLS policies enforce data isolation regardless of this UI.
 */
import { useState, useEffect } from "react";
import {
  Crown,
  Building2,
  Users,
  GraduationCap,
  School,
  Info,
  Loader2,
  AlertCircle,
  ShieldCheck,
  Network,
} from "lucide-react";
import { toast } from "sonner";

import { SectionCard, Pill } from "@/components/dashboard/primitives";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/lib/auth-context";
import { useCampuses } from "@/lib/supabase-data";
import {
  getSchoolStructureServer,
  setSchoolTypeServer,
  setMultiCampusEnabledServer,
  type SchoolStructureData,
} from "@/lib/school-structure.server";

type SchoolType = "primary" | "secondary" | "combined";

export function SchoolStructureLeadership() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: campuses } = useCampuses(schoolId);

  const [structure, setStructure] = useState<SchoolStructureData | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingType, setSavingType] = useState(false);
  const [savingCampus, setSavingCampus] = useState(false);
  const [schoolType, setSchoolType] = useState<SchoolType | null>(null);
  const [multiCampus, setMultiCampus] = useState(false);

  useEffect(() => {
    if (!schoolId) return;
    setLoading(true);
    getSchoolStructureServer({ data: { schoolId } })
      .then((r) => {
        if (r.ok) {
          setStructure(r.data);
          setSchoolType((r.data.schoolType as SchoolType) ?? null);
          setMultiCampus(r.data.multiCampusEnabled);
        } else {
          toast.error(r.error);
        }
      })
      .finally(() => setLoading(false));
  }, [schoolId]);

  async function handleSaveType() {
    if (!schoolId || !schoolType) return;
    setSavingType(true);
    const r = await setSchoolTypeServer({ data: { schoolId, schoolType } });
    setSavingType(false);
    if (!r.ok) {
      toast.error(r.error);
      return;
    }
    toast.success("School type saved");
    setStructure((s) => (s ? { ...s, schoolType } : s));
  }

  async function handleToggleMultiCampus(enabled: boolean) {
    if (!schoolId) return;
    if (!structure?.columnsExist) {
      toast.error("Multi-campus toggle requires migration 0030 to be applied first.");
      return;
    }
    setSavingCampus(true);
    const r = await setMultiCampusEnabledServer({ data: { schoolId, enabled } });
    setSavingCampus(false);
    if (!r.ok) {
      toast.error(r.error);
      // Revert the switch
      setMultiCampus(!enabled);
      return;
    }
    setMultiCampus(enabled);
    setStructure((s) => (s ? { ...s, multiCampusEnabled: enabled } : s));
    toast.success(enabled ? "Multi-campus management enabled" : "Multi-campus management disabled", {
      description: enabled
        ? "Campus management and campus selection are now available."
        : "Campus data is preserved — nothing has been deleted, merged, or reassigned.",
    });
  }

  if (loading) {
    return (
      <SectionCard title="School Structure & Leadership">
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      </SectionCard>
    );
  }

  const columnsExist = structure?.columnsExist ?? false;
  const activeSchoolType = schoolType ?? null;
  const isProposed = !activeSchoolType || !columnsExist;
  const campusCount = campuses?.length ?? 0;

  return (
    <div className="space-y-5">
      {/* School type configuration */}
      <SectionCard
        title="School Structure & Leadership"
        description="Configure your school type to define the leadership structure. The diagram below reflects the intended operational hierarchy."
      >
        {isProposed && (
          <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber/30 bg-amber/5 p-4">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-medium text-amber-800">
                {columnsExist
                  ? "School type not configured yet"
                  : "Migration 0030 not applied"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {columnsExist
                  ? "Select your school type below and save to activate the leadership diagram. Until then, this is a proposed structure."
                  : "The school_type and multi_campus_enabled columns must be added to the schools table first. Run migration 0030 in the Supabase SQL Editor, then reload this page."}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <Label className="text-sm font-medium">What does your school teach?</Label>
          <p className="text-xs text-muted-foreground">
            This sets up the right classes for you. Saving adds any classes that are missing and never removes or changes the ones you already have.
          </p>
          <RadioGroup
            value={schoolType ?? ""}
            onValueChange={(v) => setSchoolType(v as SchoolType)}
            className="grid gap-3 sm:grid-cols-3"
          >
            <SchoolTypeOption
              value="primary"
              label="Nursery & Primary"
              description="Classes: Creche to Primary 6. Led by a Head Teacher."
            />
            <SchoolTypeOption
              value="secondary"
              label="Secondary"
              description="Classes: JSS 1 to SS 3. Led by a Principal."
            />
            <SchoolTypeOption
              value="combined"
              label="Nursery, Primary & Secondary"
              description="Classes: Creche to SS 3. A Head Teacher for the primary section and a Principal for the secondary section."
            />
          </RadioGroup>

          <div className="flex items-center gap-3 pt-1">
            <Button
              size="sm"
              onClick={handleSaveType}
              disabled={savingType || !schoolType || !columnsExist}
            >
              {savingType && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Save school type
            </Button>
            {!columnsExist && (
              <span className="text-xs text-muted-foreground">
                Requires migration 0030
              </span>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Leadership diagram */}
      <SectionCard
        title="Leadership Structure Diagram"
        description={
          isProposed
            ? "Proposed structure — configure the school type above to activate."
            : `Active structure for ${activeSchoolType === "primary" ? "a Primary" : activeSchoolType === "secondary" ? "a Secondary" : "a Combined Primary + Secondary"} school.`
        }
      >
        <LeadershipDiagram
          schoolType={activeSchoolType}
          multiCampus={multiCampus}
          campusCount={campusCount}
          campusNames={campuses?.map((c) => c.name) ?? []}
        />

        <div className="mt-5 rounded-lg border border-hairline bg-secondary/30 p-4">
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              This shows who is normally in charge of what, so everyone knows where to go.
              It is a guide only. What each person can see and do is set by their role.
            </p>
          </div>
        </div>
      </SectionCard>

      {/* Multi-campus management switch */}
      <SectionCard
        title="Multi-Campus Management"
        description="Control whether campus management and campus selection are visible in the dashboard."
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-navy-5 p-2.5">
              <Network className="size-4 text-navy-foreground/70" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Multi-Campus Management</span>
                <Pill tone={multiCampus ? "emerald" : "slate"}>
                  {multiCampus ? "ON" : "OFF"}
                </Pill>
              </div>
              <p className="max-w-md text-xs text-muted-foreground">
                {multiCampus
                  ? "Campus management and campus selection are enabled. You can create campuses, assign staff, and filter by campus."
                  : "Off simplifies the interface for single-campus schools. Campus management and campus selection are hidden."}
              </p>
              <p className="text-xs text-muted-foreground">
                Turning this <strong>OFF does not delete, merge, move, or reassign</strong> any
                campus data. All campus records are preserved.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {savingCampus && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
            <Switch
              checked={multiCampus}
              onCheckedChange={handleToggleMultiCampus}
              disabled={savingCampus || !columnsExist}
            />
          </div>
        </div>

        {!columnsExist && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber/30 bg-amber/5 p-3">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
            <p className="text-xs text-muted-foreground">
              This switch requires migration 0030 to be applied. The switch is shown for
              reference but is not functional until the database columns exist.
            </p>
          </div>
        )}

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-hairline bg-secondary/30 p-3">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <p className="text-xs text-muted-foreground">
            This switch is a <strong>UI/UX convenience</strong>, not an authorization boundary.
            Only an authenticated, authorized Owner may change this setting. Campus-level
            RLS policies enforce data isolation regardless of this toggle.
          </p>
        </div>
      </SectionCard>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* School type radio option                                            */
/* ------------------------------------------------------------------ */

function SchoolTypeOption({
  value,
  label,
  description,
}: {
  value: string;
  label: string;
  description: string;
}) {
  return (
    <Label
      htmlFor={`st-${value}`}
      className="flex cursor-pointer items-start gap-3 rounded-lg border border-hairline bg-card p-3 transition hover:border-navy-25 has-[:checked]:border-brass-gold/50 has-[:checked]:bg-gold-soft/30"
    >
      <RadioGroupItem id={`st-${value}`} value={value} className="mt-0.5" />
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
      </div>
    </Label>
  );
}

/* ------------------------------------------------------------------ */
/* Leadership diagram                                                  */
/* ------------------------------------------------------------------ */

function LeadershipDiagram({
  schoolType,
  multiCampus,
  campusCount,
  campusNames,
}: {
  schoolType: SchoolType | null;
  multiCampus: boolean;
  campusCount: number;
  campusNames: string[];
}) {
  const showPrimary = schoolType === "primary" || schoolType === "combined";
  const showSecondary = schoolType === "secondary" || schoolType === "combined";
  const showCampuses = multiCampus && campusCount > 1;
  const campusLabels = showCampuses
    ? campusNames.slice(0, 3)
    : ["Your Campus"];

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[320px] space-y-0">
        {/* Owner — top of hierarchy */}
        <div className="flex justify-center">
          <RoleCard
            icon={Crown}
            title="Owner"
            subtitle="Oversees the school organization"
            description="Full access to all campuses, settings, billing, and staff."
            tone="gold"
            pill="Organization-wide"
          />
        </div>

        {/* Connecting line down */}
        <ConnectorLine />

        {/* Campus sections */}
        {showCampuses ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {campusLabels.map((name, i) => (
              <CampusColumn
                key={i}
                campusName={name}
                showPrimary={showPrimary}
                showSecondary={showSecondary}
              />
            ))}
            {campusCount > 3 && (
              <div className="flex items-center justify-center rounded-lg border border-dashed border-hairline p-4 text-sm text-muted-foreground">
                + {campusCount - 3} more campus(s)
              </div>
            )}
          </div>
        ) : (
          <CampusColumn
            campusName="Your Campus"
            showPrimary={showPrimary}
            showSecondary={showSecondary}
          />
        )}
      </div>
    </div>
  );
}

function CampusColumn({
  campusName,
  showPrimary,
  showSecondary,
}: {
  campusName: string;
  showPrimary: boolean;
  showSecondary: boolean;
}) {
  return (
    <div className="rounded-xl border border-hairline bg-secondary/20 p-4">
      {/* Campus header */}
      <div className="mb-3 flex items-center gap-2 border-b border-hairline pb-3">
        <Building2 className="size-4 text-navy-foreground/60" />
        <span className="text-sm font-semibold">{campusName}</span>
      </div>

      <div className="space-y-3">
        {/* School Manager (optional) */}
        <RoleCard
          icon={Users}
          title="School Manager"
          subtitle="Optional · One campus"
          description="Oversees authorized operations across primary and secondary sections at this campus. Cannot access other campuses."
          tone="slate"
          pill="Optional"
          dashed
          small
        />

        {/* Section leaders */}
        {(showPrimary || showSecondary) && (
          <>
            <div className="flex items-center gap-2 pt-1">
              <div className="h-px flex-1 bg-hairline" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Section Leaders
              </span>
              <div className="h-px flex-1 bg-hairline" />
            </div>

            {showPrimary && (
              <RoleCard
                icon={GraduationCap}
                title="Head Teacher / Headmaster"
                subtitle="Primary section"
                description="Leads primary section operations at this campus."
                tone="navy"
                small
              />
            )}
            {showSecondary && (
              <RoleCard
                icon={School}
                title="Principal"
                subtitle="Secondary section"
                description="Leads secondary section operations at this campus."
                tone="navy"
                small
              />
            )}
          </>
        )}

        {!showPrimary && !showSecondary && (
          <div className="flex items-center justify-center rounded-lg border border-dashed border-hairline py-6 text-sm text-muted-foreground">
            Configure school type to see section leaders
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Role card                                                           */
/* ------------------------------------------------------------------ */

function RoleCard({
  icon: Icon,
  title,
  subtitle,
  description,
  tone,
  pill,
  dashed,
  small,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  description: string;
  tone: "gold" | "navy" | "slate";
  pill?: string;
  dashed?: boolean;
  small?: boolean;
}) {
  const toneClasses = {
    gold: "border-brass-gold/40 bg-gold-soft/20",
    navy: "border-navy-15 bg-card",
    slate: "border-hairline bg-card",
  };

  const iconClasses = {
    gold: "bg-brass-gold/15 text-brass-gold-dark",
    navy: "bg-navy-5 text-navy-foreground/70",
    slate: "bg-secondary text-muted-foreground",
  };

  return (
    <div
      className={`rounded-xl border ${dashed ? "border-dashed" : ""} ${toneClasses[tone]} ${small ? "p-3" : "p-4"} transition hover:shadow-sm`}
    >
      <div className="flex items-start gap-3">
        <div className={`rounded-lg ${iconClasses[tone]} ${small ? "p-1.5" : "p-2.5"}`}>
          <Icon className={small ? "size-3.5" : "size-5"} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`${small ? "text-sm" : "text-[15px]"} font-semibold`}>{title}</span>
            {pill && (
              <span className="rounded-full border border-hairline bg-secondary px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {pill}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs font-medium text-muted-foreground">{subtitle}</div>
          <p className={`mt-1.5 text-xs leading-relaxed text-muted-foreground ${small ? "" : "max-w-xs"}`}>
            {description}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Visual connector line                                               */
/* ------------------------------------------------------------------ */

function ConnectorLine() {
  return (
    <div className="flex justify-center py-1">
      <div className="h-8 w-px bg-hairline" />
    </div>
  );
}
