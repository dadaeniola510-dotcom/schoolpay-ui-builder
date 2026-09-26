import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { AddChildDialog } from "@/components/parent/add-child-dialog";
import { LogoutButton } from "@/components/dashboard/LogoutButton";
import { useAuth } from "@/lib/auth-context";
import { useParent } from "@/components/parent/context";
import { Reveal, SectionHeading, StatusPill } from "@/components/parent/primitives";

export const Route = createFileRoute("/parent/settings")({
  head: () => ({
    meta: [
      { title: "Account Settings — SchoolPay Lite Parent" },
      {
        name: "description",
        content: "Change your password, link another child, or close your parent login.",
      },
      { property: "og:title", content: "Account Settings — SchoolPay Lite Parent" },
      {
        property: "og:description",
        content: "Change your password, link another child, or close your parent login.",
      },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { children } = useParent();
  const { session } = useAuth();
  const [saved, setSaved] = useState(false);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <SectionHeading title="Account settings" subtitle={`${session?.name ?? ""} · ${session?.email ?? ""}`} />

      <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
        <h3 className="font-display text-lg text-navy">Change password</h3>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setSaved(true);
          }}
        >
          {[
            { id: "current", label: "Current password" },
            { id: "next", label: "New password" },
            { id: "confirm", label: "Confirm new password" },
          ].map((field) => (
            <div key={field.id} className="space-y-2">
              <Label htmlFor={field.id} className="text-navy">
                {field.label}
              </Label>
              <Input
                id={field.id}
                type="password"
                required
                className="h-12 border-slate/30 bg-parchment text-navy"
              />
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              className="h-12 rounded-xl bg-navy px-6 text-parchment hover:bg-navy-soft"
            >
              Update password
            </Button>
            {saved ? <StatusPill label="Saved" tone="good" /> : null}
          </div>
        </form>
      </section>

      <Reveal>
        <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <h3 className="font-display text-lg text-navy">Log out</h3>
          <p className="text-sm text-slate">
            Sign out of your parent account. You'll need to sign in again to access fees, reports and reminders.
          </p>
          <LogoutButton
            redirectPath="/login"
            className="justify-start rounded-xl border border-slate/30 bg-white px-5 text-navy hover:bg-slate/10"
          />
        </section>
      </Reveal>

      <Reveal delay={40}>
        <section className="space-y-4 rounded-2xl border border-slate/15 bg-white p-5 card-elevate">
          <SectionHeading
            title="Linked children"
            subtitle="Each child is confirmed by the school before records appear."
            action={
              <AddChildDialog
                trigger={
                  <Button className="rounded-xl bg-brass text-navy hover:bg-brass/90">
                    <Plus className="mr-2 h-4 w-4" /> Add another child
                  </Button>
                }
              />
            }
          />
          <ul className="divide-y divide-slate/12">
            {children.map((child) => (
              <li
                key={child.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-navy">{child.name}</p>
                  <p className="truncate font-mono text-xs text-slate">
                    {child.studentId} · {child.className}
                  </p>
                </div>
                <StatusPill label="Verified" tone="gold" />
              </li>
            ))}
          </ul>
        </section>
      </Reveal>

      <Reveal delay={80}>
        <section className="space-y-4 rounded-2xl border border-destructive/30 bg-white p-5 card-elevate">
          <h3 className="flex items-center gap-2 font-display text-lg text-navy">
            <ShieldAlert className="h-5 w-5 shrink-0 text-destructive" /> Delete this account
          </h3>
          <p className="text-sm text-slate">
            Deleting removes only your parent login and its access to these records. Your child's
            school records, fees history and report cards stay with the school and are not deleted.
          </p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="h-12 rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                Delete my parent login
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-2xl bg-parchment">
              <AlertDialogHeader>
                <AlertDialogTitle className="font-display text-navy">
                  Delete your parent login?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-slate">
                  You'll lose access to fee balances, results and reminders for{" "}
                  {children.map((c) => c.name.split(" ")[0]).join(" and ")}. The school keeps all
                  student records.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-xl border-slate/30 text-navy">
                  Keep my account
                </AlertDialogCancel>
                <AlertDialogAction className="rounded-xl bg-destructive text-destructive-foreground">
                  Yes, delete my login
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>
      </Reveal>
    </div>
  );
}
