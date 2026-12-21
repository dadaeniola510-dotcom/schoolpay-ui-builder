/**
 * "Get your school ready": the few things an owner must do first, with
 * live done/not-done status and one tap to each place. Hidden once finished.
 */
import { Link } from "@tanstack/react-router";
import { Check, ChevronRight } from "lucide-react";

import type { StaffMember } from "@/lib/supabase-data";

type Item = { key: string; title: string; hint: string; to: string; done: boolean };

export function SetupChecklist({
  staff,
  multiCampus,
  campusesWithoutPrincipal,
  paymentConnected,
}: {
  staff: StaffMember[];
  multiCampus: boolean;
  /** Multi-campus only: campuses that still have no principal. */
  campusesWithoutPrincipal: number;
  /** The school's payout bank account is connected. */
  paymentConnected: boolean;
}) {
  const hasPrincipal = staff.some((s) => s.role === "principal");
  const hasFinance = staff.some((s) => s.role === "finance");

  const items: Item[] = multiCampus
    ? [
        {
          key: "principals",
          title: "Add a principal for each campus",
          hint: campusesWithoutPrincipal > 0 ? `${campusesWithoutPrincipal} campus${campusesWithoutPrincipal === 1 ? "" : "es"} still need one` : "All campuses have a principal",
          to: "/dashboard/owner/campuses",
          done: campusesWithoutPrincipal === 0,
        },
        {
          key: "manager",
          title: "Choose who oversees the principals",
          hint: "Invite a School Manager, or switch it on for yourself",
          to: "/dashboard/owner/settings",
          done: hasPrincipal && staff.some((s) => s.role === "principal" && !s.campusId),
        },
      ]
    : [
        {
          key: "principal",
          title: "Set up your principal",
          hint: "Invite them by email, or switch on \"I am also the principal\"",
          to: "/dashboard/owner/settings",
          done: hasPrincipal,
        },
      ];
  items.push({
    key: "finance",
    title: "Add your finance staff",
    hint: "The bursar or secretary who records payments and issues receipts",
    to: "/dashboard/owner/staff",
    done: hasFinance,
  });

  items.push({
    key: "bank",
    title: "Connect your school's bank account",
    hint: "Parents cannot pay fees online until this is done",
    to: "#payment-account",
    done: paymentConnected,
  });

  const remaining = items.filter((i) => !i.done).length;
  if (remaining === 0) return null;

  return (
    <div className="mb-6 rounded-2xl border border-brass-gold/40 bg-card p-5 shadow-card">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[17px] font-semibold">Get your school ready</h2>
        <span className="text-xs text-muted-foreground">{items.length - remaining} of {items.length} done</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Do these first. Your team cannot start until they are done.</p>
      <ul className="mt-4 space-y-2">
        {items.map((i) => (
          <li key={i.key}>
            {i.to.startsWith("#") ? (
              <a href={i.to} className="flex items-center gap-3 rounded-xl border border-hairline bg-background px-3.5 py-3 transition hover:border-brass-gold/50">
                <ItemBody i={i} />
              </a>
            ) : (
            <Link
              to={i.to}
              className="flex items-center gap-3 rounded-xl border border-hairline bg-background px-3.5 py-3 transition hover:border-brass-gold/50"
            >
              <ItemBody i={i} />
            </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemBody({ i }: { i: Item }) {
  return (
    <>
              <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${i.done ? "border-emerald bg-emerald text-white" : "border-border"}`}>
                {i.done ? <Check className="size-3.5" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-sm font-medium ${i.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{i.title}</span>
                <span className="block text-xs text-muted-foreground">{i.hint}</span>
              </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </>
  );
}
