import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { VerifiedBadge } from "./primitives";
import { useAuth } from "@/lib/auth-context";
import { useParent } from "./context";
import { linkPupilToParentServer } from "@/lib/student.server";

export function AddChildDialog({ trigger }: { trigger: ReactNode }) {
  const { session } = useAuth();
  const { reloadChildren } = useParent();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [childName, setChildName] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!session?.userId) {
      toast.error("Sign in to link a child.");
      return;
    }
    setBusy(true);
    try {
      const res = await linkPupilToParentServer({
        data: { admissionNo: studentId, parentId: session.userId },
      });
      setBusy(false);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${res.pupil.first_name ?? ""} ${res.pupil.last_name ?? ""} linked to your account`);
      reloadChildren();
      setDone(true);
    } catch {
      setBusy(false);
      toast.error("Something went wrong. Please try again.");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          setDone(false);
          setStudentId("");
          setChildName("");
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="rounded-2xl border-slate/20 bg-parchment sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-navy">Add another child</DialogTitle>
          <DialogDescription className="text-slate">
            Enter the Student ID printed on your child's admission letter to link them to your account.
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <VerifiedBadge className="h-12 w-12" />
            <p className="font-display text-lg text-navy">Child linked</p>
            <p className="text-sm text-slate">
              The pupil is now connected to your account. Their records will appear on your dashboard.
            </p>
            <Button
              className="mt-2 h-11 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
              onClick={() => setOpen(false)}
            >
              Done
            </Button>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="student-id" className="text-navy">
                Student ID
              </Label>
              <Input
                id="student-id"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="SPL/26/1234"
                required
                className="h-12 border-slate/30 bg-white font-mono text-navy"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="child-name" className="text-navy">
                Child's full name (optional)
              </Label>
              <Input
                id="child-name"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder="As written on the admission letter"
                className="h-12 border-slate/30 bg-white text-navy"
              />
            </div>
            <Button
              type="submit"
              disabled={busy}
              className="h-12 w-full rounded-xl bg-brass text-navy hover:bg-brass/90"
            >
              {busy ? (
                <>
                  <Loader2 className="mr-1.5 size-4 animate-spin" /> Linking…
                </>
              ) : (
                "Link child"
              )}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
