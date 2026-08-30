<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — it rewrites history on Lovable's side and the user
> will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

# Base44 dev environment

This is a frontend-only TanStack Start (Vite + React SSR) app using **Bun** as its
package manager. There is no backend, database, or external service — all data is
hardcoded mock data under `src/lib/mock/`. No secrets are required.

## Running it

```
docker compose -f docker-compose.base44.yml up -d
```

- The `oven/bun:1-debian` image bind-mounts the repo at `/app` and runs
  `bun install --frozen-lockfile && bun run dev --host 0.0.0.0`.
- The Lovable Vite config (`@lovable.dev/vite-tanstack-config`) pins the dev
  server to **port 8080** via its sandbox detection, so the compose maps host
  port **3000 → container 8080**. Do not "fix" this to 3000:3000.
- `vite.config.ts` sets `server.allowedHosts: true` so the preview's external
  proxy hostname is accepted (Vite otherwise 403s unknown hosts). This is
  required for the Base44 preview; keep it.
- Live reload is active — edits to `src/` hot-reload without a rebuild.

## Verifying

- `curl -sf -H "Host: external-preview.example.com" http://localhost:3000/`
  must return 200 with SSR HTML referencing `/src/...` paths (live source, not
  a prebuilt bundle).
- Routes live under `src/routes/` (Admin `/admin`, Owner `/dashboard/owner`,
  Finance `/finance`, Principal `/principal`). The homepage is `/`.
