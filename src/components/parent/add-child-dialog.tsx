import { useState, type ReactNode } from "react";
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

export function AddChildDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setDone(false);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="rounded-2xl border-slate/20 bg-parchment sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl text-navy">Add another child</DialogTitle>
          <DialogDescription className="text-slate">
            Enter the student ID printed on your child's admission letter. The school confirms the
            link before records appear.
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <VerifiedBadge className="h-12 w-12" />
            <p className="font-display text-lg text-navy">Request sent to the school</p>
            <p className="text-sm text-slate">
              You'll get an email once the school approves the link. Demo only — nothing is saved
              yet.
            </p>
            <Button
              className="mt-2 h-11 w-full rounded-xl bg-navy text-parchment hover:bg-navy-soft"
              onClick={() => setOpen(false)}
            >
              Done
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setDone(true);
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="student-id" className="text-navy">
                Student ID
              </Label>
              <Input
                id="student-id"
                placeholder="SPL-2026-000000"
                required
                className="h-12 border-slate/30 bg-white font-mono text-navy"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="child-name" className="text-navy">
                Child's full name
              </Label>
              <Input
                id="child-name"
                placeholder="As written on the admission letter"
                required
                className="h-12 border-slate/30 bg-white text-navy"
              />
            </div>
            <Button
              type="submit"
              className="h-12 w-full rounded-xl bg-brass text-navy hover:bg-brass/90"
            >
              Send link request
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
