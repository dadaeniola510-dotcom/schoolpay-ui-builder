import { useEffect, useState } from "react";

import { getSignedFileUrlServer } from "@/lib/file-access.server";

/** Resolves a stored file link to a short-lived signed link (works whether the bucket is public or private). */
export function useSignedUrl(url: string | null | undefined): string | null {
  const [signed, setSigned] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    setSigned(null);
    if (!url) return;
    getSignedFileUrlServer({ data: { url } })
      .then((r) => {
        if (!off) setSigned(r.ok ? r.url : null);
      })
      .catch(() => {
        if (!off) setSigned(null);
      });
    return () => {
      off = true;
    };
  }, [url]);
  return signed;
}
