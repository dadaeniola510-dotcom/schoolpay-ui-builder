// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: {
      // Expose public Supabase credentials to the client bundle. In Vite only
      // VITE_-prefixed vars reach the browser by default; our env vars use
      // plain names, so we statically define them here. The anon key is public
      // by design (protected by RLS). Service-role / Paystack secret keys are
      // never included — they stay server-side in *.server.ts files.
      "process.env.SUPABASE_URL": JSON.stringify(process.env.SUPABASE_URL ?? ""),
      "process.env.SUPABASE_ANON_KEY": JSON.stringify(process.env.SUPABASE_ANON_KEY ?? ""),
      "process.env.PAYSTACK_PUBLIC_KEY": JSON.stringify(process.env.PAYSTACK_PUBLIC_KEY ?? ""),
    },
    server: {
      // Base44 serves the preview through a proxy hostname that changes per
      // environment, so allow all hosts.
      allowedHosts: true,
    },
  },
});
