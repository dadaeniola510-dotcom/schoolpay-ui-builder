import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useState } from "react";

import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

/**
 * Shared logout button for every authenticated dashboard.
 *
 * Calls the existing Supabase Auth sign-out via useAuth().signOut(),
 * clears cached session state, then replaces the current history entry
 * with the login page (replace: true) so browser Back/Forward cannot
 * return to the protected page.
 */
export function LogoutButton({
  redirectPath = "/login",
  label = "Log out",
  className,
}: {
  /** Where to send the user after sign-out. Admins use /staff-login. */
  redirectPath?: string;
  /** Optional label override. */
  label?: string;
  /** Extra classes for the button (text colour, alignment, etc.). */
  className?: string;
}) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function handleLogout() {
    if (busy) return;
    setBusy(true);
    try {
      await signOut();
    } catch (err) {
      console.error("[logout] signOut failed:", err);
    }
    // Always navigate away — even if signOut threw, the session is cleared
    // in the auth context, and RoleGuard would redirect anyway.  Using
    // replace:true removes the protected page from the history stack so
    // browser Back/Forward cannot return to it.
    setBusy(false);
    navigate({ to: redirectPath, replace: true });
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={busy}
      aria-label={label}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors disabled:opacity-50",
        className,
      )}
    >
      <LogOut className="size-4 shrink-0" />
      <span className="truncate">{busy ? "Signing out…" : label}</span>
    </button>
  );
}
