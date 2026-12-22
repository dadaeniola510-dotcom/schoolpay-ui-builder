/**
 * Licence status banner — shows trial days remaining, licence-payment warnings,
 * the "support year ending / management fee due" notice, and paused state. Displayed at the top of principal/owner
 * dashboards so the school always knows their subscription status.
 *
 * When suspended, the banner is a blocking alert. During trial/grace, it's
 * an informational notice with a link to the payment page.
 */
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Clock, CreditCard, Ban } from "lucide-react";

import { useSubscriptionState } from "@/lib/supabase-data";
import { useAuth } from "@/lib/auth-context";

export function SubscriptionBanner() {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: sub, loading } = useSubscriptionState(schoolId);

  if (loading || !sub) return null;

  // Active with no message — nothing to show
  if (sub.status === "active" && !sub.message) return null;

  const paymentPath = session?.role === "owner"
    ? "/dashboard/owner/subscription-payment"
    : "/principal/subscription-payment";

  const config = bannerConfig(sub.status, sub.daysRemaining, sub.message);

  return (
    <div className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm ${config.className}`}>
      <config.icon className={`size-5 shrink-0 ${config.iconColor}`} />
      <div className="flex-1">
        <span className="font-medium">{config.title}</span>
        {sub.message && (
          <span className="text-muted-foreground"> {sub.message}</span>
        )}
      </div>
      {session?.role === "owner" && (sub.status !== "active" || sub.message) && (
        <Link
          to={paymentPath}
          className="shrink-0 rounded-lg bg-gold px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-gold/90"
        >
          {sub.status === "management_due" || sub.status === "active" ? "Pay management fee" : "Buy licence"}
        </Link>
      )}
    </div>
  );
}

/**
 * Restricted-mode guard. Wrap a "create" button or action area — when the
 * school is suspended, this shows a blocking message instead of the children.
 */
export function RestrictedMode({ action, children }: { action: string; children: React.ReactNode }) {
  const { session } = useAuth();
  const schoolId = session?.schoolId ?? null;
  const { data: sub, loading } = useSubscriptionState(schoolId);

  if (loading) return null;

  const paymentPath = session?.role === "owner"
    ? "/dashboard/owner/subscription-payment"
    : "/principal/subscription-payment";

  if (sub && !sub.canUseApp) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        <Ban className="size-5 shrink-0" />
        <span>
          {action} is disabled because your school&apos;s access is paused.{" "}
          <Link to={paymentPath} className="font-semibold underline">
            Buy your licence to restore access
          </Link>
          .
        </span>
      </div>
    );
  }

  return <>{children}</>;
}

function bannerConfig(status: string, daysRemaining: number, message: string | null) {
  switch (status) {
    case "trial":
      if (daysRemaining <= 3) {
        return {
          title: `Trial ends in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"}`,
          icon: AlertTriangle,
          className: "border-amber-300 bg-amber-50 text-amber-900",
          iconColor: "text-amber-600",
        };
      }
      return {
        title: `Trial: ${daysRemaining} days remaining`,
        icon: Clock,
        className: "border-blue-200 bg-blue-50 text-blue-900",
        iconColor: "text-blue-600",
      };
    case "active":
      return {
        title: "Support year ending soon",
        icon: Clock,
        className: "border-amber-300 bg-amber-50 text-amber-900",
        iconColor: "text-amber-600",
      };
    case "management_due":
      return {
        title: "Management fee due",
        icon: AlertTriangle,
        className: "border-orange-300 bg-orange-50 text-orange-900",
        iconColor: "text-orange-600",
      };
    case "payment_required":
    case "grace":
      return {
        title: "Licence payment required",
        icon: CreditCard,
        className: "border-orange-300 bg-orange-50 text-orange-900",
        iconColor: "text-orange-600",
      };
    case "suspended":
      return {
        title: "Access paused",
        icon: Ban,
        className: "border-red-300 bg-red-50 text-red-900",
        iconColor: "text-red-600",
      };
    default:
      return {
        title: "",
        icon: CreditCard,
        className: "",
        iconColor: "",
      };
  }
}
