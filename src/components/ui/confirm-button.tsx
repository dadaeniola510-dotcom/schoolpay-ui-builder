import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * A destructive-action button that confirms with a second click instead of
 * window.confirm(). Native confirm() dialogs are blocked (and can hang the
 * page) inside sandboxed iframes such as the app preview, which made
 * Disconnect/Remove buttons appear dead. First click arms the button and
 * shows the confirm label; a second click within 5s runs the action.
 */
export function ConfirmButton({
  onConfirm,
  children,
  confirmLabel = "Click again to confirm",
  busy = false,
  busyLabel = "Working…",
  ...buttonProps
}: React.ComponentProps<typeof Button> & {
  onConfirm: () => void;
  confirmLabel?: string;
  busy?: boolean;
  busyLabel?: string;
}) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  return (
    <Button
      {...buttonProps}
      disabled={busy || buttonProps.disabled}
      onClick={() => {
        if (busy) return;
        if (!armed) {
          setArmed(true);
          timer.current = setTimeout(() => setArmed(false), 5000);
          return;
        }
        if (timer.current) clearTimeout(timer.current);
        setArmed(false);
        onConfirm();
      }}
    >
      {busy ? (
        <>
          <Loader2 className="mr-1.5 size-4 animate-spin" /> {busyLabel}
        </>
      ) : armed ? (
        confirmLabel
      ) : (
        children
      )}
    </Button>
  );
}
