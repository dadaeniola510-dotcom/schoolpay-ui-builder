import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, ShieldAlert } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth-context";
import { deleteAccountServer } from "@/lib/delete-account.server";

/**
 * Shared "Delete my account" confirmation dialog.
 *
 * - Calls deleteAccountServer (server derives identity from session).
 * - On success: signs out + redirects to redirectPath with replace:true.
 * - Double-submit safe: button disabled while busy; after the first call
 *   the server returns an auth error (user_roles already deleted).
 */
export function DeleteAccountDialog({
  redirectPath = "/login",
  triggerLabel = "Delete my account",
  accountLabel = "your",
}: {
  redirectPath?: string;
  triggerLabel?: string;
  accountLabel?: string;
}) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await deleteAccountServer();
      if (!result.ok) {
        toast.error(result.error);
        setBusy(false);
        return;
      }
      // Success — sign out and redirect
      try {
        await signOut();
      } catch {
        // signOut may throw if the auth user is already deleted — that's fine
      }
      toast.success("Your account has been deleted.");
      navigate({ to: redirectPath, replace: true });
    } catch (err) {
      console.error("[deleteAccount] failed:", err);
      toast.error("Something went wrong. Please try again or contact support.");
      setBusy(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="destructive">{triggerLabel}</Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <ShieldAlert className="size-5 text-destructive" />
            Delete {accountLabel} account?
          </AlertDialogTitle>
          <AlertDialogDescription>
            This action is <strong>permanent and cannot be undone</strong>. Your login,
            profile, and personal data will be removed. School records, student data, and
            financial records will be preserved.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={busy}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {busy ? (
              <>
                <Loader2 className="mr-1.5 size-4 animate-spin" /> Deleting…
              </>
            ) : (
              "Yes, delete my account"
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
