# CLAUDE.md

Website for Furever Found in Fremont, Inc., a small volunteer-run animal rescue in Riverton, WY. It runs as one Cloudflare Worker with static assets. Adoptable animals come live from PawPlacer, the rescue's records system. The site owner is new to web development, so explain changes in plain language and keep everything easy to read and edit by hand. Claude wrote the existing code in earlier chats on claude.ai, and the owner uploaded it to GitHub as-is. The owner didn't write it, so don't assume they know why something was done a certain way. Explain it from the code.

## How it works today

> Update this section whenever a step toward the target below lands. Done so far: the build step, shared header/footer, and splitting the Worker into `index.js` (routing), `pawplacer.js` and `render.js`. Still to do: the known issues below.

- **Frontend:** the 11 page sources live in `site/pages/`. Each one holds only its title and body. `npm run build` (`scripts/build.mjs`) wraps them in the shared header and footer from `site/partials/` and writes complete pages to `dist/`, along with `style.css`, `images/` and any `site/*.js` page scripts. `adopt.html` has an inline module script that fetches `/api/pets` and draws the animal cards. It imports its labels from `/labels.js`.
- **Shared labels:** `site/labels.js` (no dependencies) is the one copy of how an animal's facts read to visitors (`cap`, `ageLabel` with Puppy/Kitten, `sizeLabel`). The browser loads it as `/labels.js`, and `src/render.js` imports the same file.
- **Backend:** `src/index.js` is a Worker that only routes. It has two routes:
  - `GET /api/pets?species=` returns public-safe pet JSON.
  - `GET /adopt/<slug>` renders a server-side page for one animal.
  `src/pawplacer.js` fetches the animals, and `src/render.js` builds the HTML for the pet page, the 404 page and the "unavailable" page. `render.js` returns the pieces of a page (`{ status, title, head, content }`). `index.js` wraps them in the same shell as the build (`src/layout.js`), and imports the partials directly as text (`import header from "../site/partials/header.html"`). Because `render.js` never imports the partials, its tests run in plain Node. Everything else goes to static assets in `dist/` (`env.ASSETS`). Pet data comes from `pawplacer-sdk` 3.x (`pets.listAll` with `status: "available"` and `publicOnly: true`, so PawPlacer drops hidden and sample records and every page is fetched). `publicPets()` then spreads the species evenly through the list by their share (`spreadBySpecies`; 2 dogs : 1 cat → dog, dog, cat…), keeping PawPlacer's order within each species, so the Adopt page's "All" list doesn't open with a block of dogs. It is cached for 5 minutes with the Cache API. SDK 3 rejects the **whole** list if one record is odd, so the last good list is also kept and shown for up to 7 days when PawPlacer fails (`docs/adr/0001-sdk3-with-last-good-list.md`). `/api/pets` sends an `x-pets-source` header (`cache`, `pawplacer` or `last-good`) showing where the list came from.
- **Config:** `wrangler.toml` runs the build before every `wrangler dev` and `wrangler deploy`, serves `dist/`, sets `run_worker_first` for `/api/*` and `/adopt/*`, and sets the `PAWPLACER_IMAGE_BASE` var. `PAWPLACER_API_KEY` is a Cloudflare **secret** that lives in the dashboard, never in the repo. Locally it goes in `.dev.vars`.
- **Deploy:** pushing to `main` on GitHub triggers a Cloudflare Workers Builds deploy (`npx wrangler deploy`), which goes live. Pushing any other branch builds a **preview** (`npx wrangler preview`) with its own URL and leaves the live site alone. Previews read their variables only from `[previews.vars]` in `wrangler.toml`, and their secrets only from the dashboard's "Previews Base" tab. When you add a variable or secret, add it for both.
  - In Previews Base, store keys with type **Secret**, never Text. Every deploy replaces Text variables with `[previews.vars]`, so a Text key disappears.
  - A preview copies Previews Base secrets only when it is **first created**. If a secret is added after a branch's preview exists, run `npx wrangler preview delete --name <branch> -y`, then push to the branch again.
  - The Wrangler login can reach more than one Cloudflare account, so CLI commands need `CLOUDFLARE_ACCOUNT_ID` set to the account that hosts the `furever-found` Worker.

## Target architecture

```
site/                   source for every static page (edit here)
  pages/*.html          one file per page: a first line <title>…</title>, then the page body (<main>…</main>)
  partials/header.html  the one header + nav
  partials/footer.html  the one footer
  labels.js             display labels shared by the browser and the Worker
  style.css
  images/
src/                    the Worker
  index.js              routing only
  pawplacer.js          the only module that talks to PawPlacer (fetch, field whitelist, cache)
  render.js             HTML for server-rendered pages (pet page, 404, error)
  layout.js             the page shell shared by the build and the Worker
  org.js                rescue facts used in more than one place: phone, email, address, EIN, apply URL, Facebook URL
scripts/build.mjs       zero-dependency Node script: site/ → dist/
dist/                   build output, served as assets. Generated, never edited, gitignored
test/*.test.js          node:test tests
```

The build (`scripts/build.mjs`) wraps each page in the shared header and footer, sets `aria-current` on the matching nav link, fills `{{org.*}}` placeholders from `src/org.js`, and copies `style.css` and `images/` into `dist/`. The Worker's server-rendered pages use **the same** partials and `org.js`, so the header and footer exist in exactly one place.

## Rules

### Tooling: keep it minimal

- Use only **Node.js (LTS) + npm + Wrangler**. Add no frameworks, bundlers, CSS tools, template engines or UI libraries.
- Runtime dependencies: `pawplacer-sdk` only. Dev dependencies: `wrangler` only. Ask before adding any package, and say why the standard library isn't enough.
- Pin exact versions and commit `package-lock.json`.
- Tests use the built-in `node:test` and `node:assert`. File work uses `node:fs` and `node:path`.
- npm scripts are the single entry points: `npm run build`, `npm run dev` (build + `wrangler dev`), `npm test`, `npm run deploy` (rarely used, since deploys come from `main`).
- `wrangler.toml` runs the build itself (`[build] command = "node scripts/build.mjs"`), so `wrangler dev`, `wrangler deploy` and Workers Builds all build the same way.

### Pages and HTML

- Edit pages in `site/`. Never hand-edit `dist/`.
- Never copy the header, nav or footer into a page. Change `site/partials/` instead.
- Links and asset paths are root-absolute and extensionless: `/about`, `/style.css`, `/images/logo.png`. Never use `about.html` or relative `style.css`.
- Rescue facts (phone, email, address, EIN, apply URL) come from `src/org.js` through `{{org.*}}`. Never retype them.
- Page scripts stay small and inline, or go in `site/*.js` with no dependencies. Build DOM with `textContent` and `createElement`. Never put API data into `innerHTML`.
- Keep the plain, accessible HTML that's here now: real headings, `alt` text on every image, `aria-pressed` and `aria-live` where they're used today.

### Worker

- `index.js` only routes. PawPlacer access lives only in `pawplacer.js`, and HTML strings live only in `render.js`.
- **Privacy:** only the fields in the `toPublicPet()` whitelist (`src/pawplacer.js`) ever leave the Worker. Never pass raw PawPlacer objects to a response. Health notes, vet data, adopter data, internal fields and PawPlacer custom fields (which sit at the top level of each pet in SDK 3) must stay private. Use a **Read only** key without "Read internal pet fields", and never pass `includeInternal`. Adding a public field is a deliberate change that you call out in the PR.
- Escape every value interpolated into server-rendered HTML with `esc()`.
- One function owns each piece of pet display logic (age label, size label, slug), and the browser and the Worker share it. Labels live in `site/labels.js`. Don't keep two copies that drift.
- Errors: `/api/*` returns JSON `{ error }` with no-store, and pages return the friendly 503 page. Log through `console.error`.
- Secrets only come from `env`. For local development, put them in `.dev.vars` (gitignored) and never commit them.

### Accounts and access

- The rescue's founder must have admin access, equal to or greater than the site maintainer's, on **every** account the site depends on: GitHub organization, Cloudflare, PawPlacer, the domain, email, and any service added later. The rescue must never be locked out of its own site.
- When adding a service, key or integration, set up the founder's admin access as part of the same change, or flag that it is still missing.
- This repo is **public**. Never commit secrets, account IDs, personal names or contact details beyond the rescue's public ones in `src/org.js`.

### Workflow

- Because `main` deploys straight to production, work on a branch. Run `npm test` and `npm run build`, check the result in `npm run dev`, then merge.
- Write commit messages that say what changed ("Move header into partial"), not "Add files via upload".
- After `npm run dev` or `wrangler dev`, make sure the server actually stopped. On Windows its `workerd.exe` child can survive its parent and keep serving stale code on the port.
- Make small, separate changes. Do the restructuring before any feature work, one step at a time, checking the live pages after each step.

## Known issues to fix (in rough order)

1. **Public placeholders:** yellow `.todo` notes show on the donate, foster and events pages. That is a content decision for the site owner, not a code fix.

### Animal card photos

Card photos use a **4:5 portrait frame, cropped from the middle** (`.pet img` and `.pet .ph` in `site/style.css`). Every PawPlacer photo checked (21 animals, Dec 2026) was portrait or square, with 3:4 typical. The old 4:3 landscape frame cut off heads. Shifting the crop upward was tried and rejected: it fixed some heads but cut off animals sitting low in the photo.
- **If heads still get clipped:** switch both rules to `aspect-ratio:3/4` (portrait, middle). It shows nearly the whole typical photo, and cards get about 7% taller.
- **Before changing it again:** compare the options against the real animals on a preview.

Fixed so far: CSS rules defined twice (`.hero`, `.pet`, `.pet div` padding), the PawPlacer list capped at 100 with hidden and sample pets counted toward it (SDK 3 `listAll` + `publicOnly`), display labels duplicated between the Adopt page and the Worker (now one copy in `site/labels.js`), routing and HTML mixed together in `src/index.js` (the HTML now lives in `src/render.js`), one bad PawPlacer record blanking the whole Adopt page (records are now validated one by one in `src/pawplacer.js` and bad ones skipped with a log warning), animal card photos cropping off heads, the site-wide `noindex` tag (pages are now visible to search engines), duplicated header/footer, mixed link styles, the one-string `template.js`, the stray `public/wrangler.toml`, and the missing `.gitignore`, lockfile and tests.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `Furever-Found-in-Fremont/furever-found`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
