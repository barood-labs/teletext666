# Deploying TELETEXT 666

Two deployment targets. Pick by what you need:

| | GitHub Pages (static) | Hugging Face Docker Space (full server) |
|---|---|---|
| URL | `https://barood-labs.github.io/teletext666/` | `https://<you>-teletext666.hf.space` |
| Renders viewers | yes | yes |
| Plain-text snapshots (`/en/100.txt`) | yes | yes (also live `/100` for curl) |
| SMS parts (`/sms/en/100.txt`) | yes | yes, plus live `/sms?body=P300` |
| `curl` content negotiation | **no** — static files only | **yes** (UA / `?format=text`) |
| Freshness | hourly (cron `17 * * * *`) + every push to main | live (fetches feeds per request, 10-min cache) |
| Secrets needed | none | none (public space) or your HF token to push |

## GitHub Pages (static publish)

`.github/workflows/pages.yml` runs `npm test`, `npm run check`, then the headless Page
Editor run:

```
node src/publish.ts --out site --base /teletext666/
```

Every page × {en, ar} is rendered through the live pipeline (failing feeds become
OFF AIR pages, never a crash), validated with the teletext-mcp `readPage` core, and
deployed from the `site` artifact. To use it: repo Settings → Pages → Source:
GitHub Actions. No secrets.

Locally the same run is `npm run publish` (defaults: `--out site --base /`).

Honest limits of the static build: there is no server, so `curl host/100`
negotiation and `/sms?body=P300` do not exist there — the pre-rendered
`<num>.txt` and `sms/<lang>/<num>.txt` files stand in for them, refreshed hourly.
Links inside the pages are base-path aware (`/teletext666/...`).

## Hugging Face Docker Space (full server)

Deploy the whole `src/server.ts` (content negotiation, `/sms?body=`, live feeds):

1. Create a Space → Docker → blank template.
2. Push this repo to the Space's `main` branch (the `Dockerfile` builds it:
   `node:22-alpine`, non-root, `ENV PORT=7860`).
3. The Space README needs this front-matter (HF routes traffic on `app_port`):

   ```yaml
   ---
   title: teletext666
   sdk: docker
   app_port: 7860
   ---
   ```

The server listens on `$PORT` (default 7860 in the container, 6660 locally).
