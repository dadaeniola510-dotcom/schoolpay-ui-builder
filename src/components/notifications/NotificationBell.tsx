import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Item = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Free in-app notifications for the signed-in user. Reads only their own rows (RLS). */
export function NotificationBell({ className }: { className?: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb
      .from("notifications")
      .select("id,title,body,link,read_at,created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    setItems((data as Item[]) ?? []);
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, [load]);

  const unread = items.filter((i) => !i.read_at).length;

  async function markAll() {
    const sb = getSupabase();
    if (!sb || unread === 0) return;
    const now = new Date().toISOString();
    setItems((v) => v.map((i) => ({ ...i, read_at: i.read_at ?? now })));
    await sb.from("notifications").update({ read_at: now }).is("read_at", null);
  }

  async function openItem(i: Item) {
    const sb = getSupabase();
    if (sb && !i.read_at) {
      setItems((v) => v.map((x) => (x.id === i.id ? { ...x, read_at: new Date().toISOString() } : x)));
      await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", i.id);
    }
    setOpen(false);
    if (i.link) void navigate({ to: i.link as never });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
          className={cn("relative rounded-full border border-hairline bg-card p-2.5 shadow-sm hover:bg-secondary/60", className)}
        >
          <Bell className="size-4" />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 grid min-w-[18px] place-items-center rounded-full bg-destructive px-1 text-[10px] font-semibold leading-[18px] text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,22rem)] p-0">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          <button
            type="button"
            onClick={markAll}
            disabled={unread === 0}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-40"
          >
            <CheckCheck className="size-3.5" /> Mark all read
          </button>
        </div>
        <ul className="max-h-[60vh] divide-y divide-border/70 overflow-y-auto">
          {items.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-muted-foreground">You're all caught up.</li>
          ) : (
            items.map((i) => (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => void openItem(i)}
                  className={cn("flex w-full gap-3 px-4 py-3 text-left hover:bg-muted/50", !i.read_at && "bg-gold/5")}
                >
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", i.read_at ? "bg-transparent" : "bg-gold")} />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{i.title}</span>
                    {i.body ? <span className="block text-xs text-muted-foreground">{i.body}</span> : null}
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">{ago(i.created_at)}</span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
