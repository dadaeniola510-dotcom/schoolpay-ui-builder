import type { ReactNode } from "react";

import { useSignedUrl } from "@/lib/use-signed-url";

/** An anchor to a stored file that opens through a short-lived signed link. */
export function SignedLink({ url, className, children }: { url: string; className?: string; children: ReactNode }) {
  const signed = useSignedUrl(url);
  return (
    <a href={signed ?? undefined} target="_blank" rel="noreferrer" className={className} aria-busy={!signed}>
      {children}
    </a>
  );
}
