import { useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";

import { useSignedUrl } from "@/lib/use-signed-url";

const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

let pdfjsPromise: Promise<any> | null = null;
function loadPdfJs(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as any;
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  if (!pdfjsPromise) {
    pdfjsPromise = new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = PDFJS;
      el.onload = () => {
        w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        resolve(w.pdfjsLib);
      };
      el.onerror = () => {
        pdfjsPromise = null;
        reject(new Error("pdf.js failed to load"));
      };
      document.head.appendChild(el);
    });
  }
  return pdfjsPromise;
}

type Kind = "pdf" | "image" | "other";
function kindOf(url: string): Kind {
  const clean = url.split("?")[0]!.toLowerCase();
  if (clean.endsWith(".pdf")) return "pdf";
  if (/\.(png|jpe?g|gif|webp)$/.test(clean)) return "image";
  return "other";
}

/** Reads a note inside the app: pages are drawn on screen, with no download or open-in-new-tab buttons. */
export function NoteViewer({ title, url: rawUrl, onClose }: { title: string; url: string; onClose: () => void }) {
  const kind = kindOf(rawUrl);
  const signedUrl = useSignedUrl(rawUrl);
  const url = signedUrl ?? "";
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "fallback">(kind === "pdf" ? "loading" : "ready");
  const [progress, setProgress] = useState("");

  useEffect(() => {
    if (kind !== "pdf" || !url) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const pdf = await pdfjs.getDocument({ url }).promise;
        const box = host.current;
        if (!box || cancelled) return;
        box.innerHTML = "";
        const width = Math.min(box.clientWidth, 900);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        for (let i = 1; i <= pdf.numPages; i++) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: (width / base.width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          canvas.style.width = `${width}px`;
          canvas.style.height = `${viewport.height / dpr}px`;
          canvas.className = "mx-auto mb-3 rounded-lg bg-white shadow-sm";
          box.appendChild(canvas);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
          if (i === 1) setState("ready");
          setProgress(`Page ${i} of ${pdf.numPages}`);
        }
        setProgress("");
      } catch {
        if (!cancelled) setState("fallback");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [kind, url]);

  const stop = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-ink-navy/95" onContextMenu={stop}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-parchment">
        <div className="min-w-0">
          <p className="truncate font-display text-base">{title}</p>
          {progress && <p className="text-xs text-parchment/60">Loading… {progress}</p>}
        </div>
        <button onClick={onClose} aria-label="Close" className="rounded-lg bg-white/10 p-2 hover:bg-white/20">
          <X className="size-5" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6" style={{ WebkitTouchCallout: "none" }}>
        {state === "loading" && (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-parchment/70">
            <Loader2 className="size-4 animate-spin" /> Opening notes…
          </div>
        )}
        {kind === "pdf" && state !== "fallback" && <div ref={host} className="mx-auto max-w-[900px] select-none" />}
        {kind === "image" && url && <img src={url} alt={title} draggable={false} onContextMenu={stop} className="mx-auto max-w-full select-none rounded-lg bg-white" />}
        {url && (kind === "other" || state === "fallback") && (
          <iframe
            title={title}
            src={`https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(url)}`}
            className="h-full min-h-[70vh] w-full rounded-lg bg-white"
          />
        )}
      </div>
    </div>
  );
}
