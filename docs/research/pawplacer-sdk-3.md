# PawPlacer SDK 3.0: what it means for our site

*Researched 14 December 2026. This is research only. No code, packages or settings were changed.*

## The short version

- **Nothing breaks today.** The site uses `pawplacer-sdk` **1.5.0**, pinned exactly, so nothing changes until we choose to upgrade. PawPlacer says SDK and CLI 1.x "still work". They give **no shutdown date** for 1.x.
- **The upgrade is a real rewrite of `src/pawplacer.js`, not a version bump.** Several field names change. If we only bumped the version number, the Adopt page would go **empty**, because the field our code checks to decide whether a pet is public (`show_public`) no longer exists.
- **3.0 fixes most of known issue #2.** A new `publicOnly: true` option makes PawPlacer itself hide non-public and sample pets, so they no longer use up the 100-pet page. There is now proper paging (`pets.listAll`) too.
- **It still runs on Cloudflare Workers**, and PawPlacer says so explicitly. It has no dependencies, and the bundle is still small.
- **The CLI is a separate, optional tool** (`pawplacer-cli`). It's handy for checking data, but the site doesn't need it. Under CLAUDE.md's rules it would need your OK first. I recommend not adding it to the project.
- **Recommended:** upgrade, on a branch, in one careful change. Make a new **Read only** API key for it. Check the result on a preview against the real animals before merging.

The latest version is **3.1.0** (12 Dec 2026). Versions 2.0.0–2.3.1 were previews and are now deprecated, so the real jump is **1.5.0 → 3.1.0**.

---

## 1. What breaks when moving from 1.5.0 to 3.x

Today `src/pawplacer.js` makes one call:

```js
const client = new PawPlacerClient({ apiKey: env.PAWPLACER_API_KEY });
const result = await client.pets.list({ status: "available", limit: 100 });
const pets = publicPets(result?.data, env.PAWPLACER_IMAGE_BASE);
```

**The call itself still works in 3.x.** `pets.list`, `status`, `limit` (still 1–100) and `result.data` all keep their names, and passing `apiKey` to the client is still supported. What changes is **what comes back inside each pet**. Here is our code compared with 3.x, item by item:

| What our code uses | In 3.x | Effect on our site if we just bumped the version |
|---|---|---|
| `p.show_public !== true` → skip | `show_public` is **renamed** `visible_to_adopters` | **Every pet skipped, Adopt page empty.** This is the big one. |
| `p.is_sample` → skip | Still exists (`is_sample: true` on sample pets) | OK, and `publicOnly` makes it unnecessary anyway |
| `p.image_url` (main photo) | **Removed.** `photos[0]` is the main photo | Main photo lost |
| `p.image_urls` (more photos) | **Renamed** `photos` | **No photos at all**, so cards show the placeholder |
| `p.age_category === "youngest"` → "Puppy"/"Kitten" | Value is now **`baby`** | "Puppy"/"Kitten" label lost; shows "Baby" |
| `SIZE.xSmall`, `SIZE.xLarge` in `src/index.js` | Values are now **`x_small`**, `x_large` | Pet page shows "X_small" instead of "Extra small" |
| `good_with` / `bad_with` / `temperaments` shown with `cap()` | Values are snake_case keys like `first_time_owners` | Chips read "First_time_owners" |
| `p.spayed === true` | Now `true`, `false` or `null` | OK, our check still works |
| `p.adoption_fee` | Now shows the pet's own fee, **or the fee from PawPlacer's fee rules** when the pet has none | Pets with no fee of their own may suddenly show one. Its format (text "$125" or a number) is **not confirmed** |
| Empty text came back as `""` | Now comes back as `null`; empty lists are `[]` | OK, our `text()` and `list()` helpers already handle this |
| `breed`, `species`, `sex`, `size`, `description`, `id`, `name` | Same names | OK |

Two other 3.x behaviours matter for us:

- **Labels, the right way.** 3.x adds `label(form, key, value)`. It turns `x_small` into "Extra Small" using the option labels set in PawPlacer, so we wouldn't keep our own lists like `SIZE` and `AGE`. That needs one extra call (`pets.getForm()`) to cache alongside the pets. That's a nice fit for known issue #1 (duplicated display logic), but it's optional.
- **Stricter checking.** 3.x checks every response against the shape it expects. If something doesn't match, it throws `invalid_response` instead of handing the data back. The docs don't say whether **one** odd pet record makes the **whole list** call fail. If it does, that would undo our recent fix ("skip bad records instead of blanking the Adopt page"). **Not confirmed.** Test it on a preview before merging.

Other renames don't touch our code, but they're listed in the changelog for completeness: `findPets`/`findMany` → `list`/`listAll`, `retryLimit` → `maxRetries`, the built-in `cache` option removed (we cache ourselves already, so no loss), `lastResponseMeta` → `responseMeta(result)`, and error objects reworked (`PawPlacerError` with a `code`).

## 2. Paging and known issue #2

Known issue #2 says three things are wrong. 3.x fixes all three:

| Problem today | In 3.x |
|---|---|
| Hidden and sample pets count toward the 100 before we filter them out | `publicOnly: true` makes **PawPlacer** drop them before counting. It keeps only pets with "a public status, **Visible to adopters** on, and not sample data". The SDK even **throws** if the server didn't apply the filter, so this can't silently fail open. |
| Capped at 100 | Each page is still at most 100. `pets.listAll({...})` now walks every page for you, using a cursor, so pets aren't skipped or repeated while it runs. |
| No paging | `offset`, `cursor`/`nextCursor`, `hasMore` and `total` are all available. |

So yes, **3.x filters public and sample pets on the server side.** Two cautions:

- **`publicOnly` filters pets, not fields.** A public pet still arrives with staff-only fields such as `intake_date`. **Our `toPublicPet` whitelist is still essential** and must stay.
- **"A public status" might cover more than `available`.** For example, the rescue may treat "hold" as public. To keep today's behaviour exactly, pass both: `{ status: "available", publicOnly: true }`. Whether to also show other statuses is a separate decision for the rescue.

The new default page size is **20** when `limit` isn't given, so the upgrade should keep `limit: 100` (or use `listAll`). Rate limits are generous for us: 2,000 list requests per hour per key, and we make about one every 5 minutes thanks to the cache.

## 3. Field changes and privacy

New or renamed pet fields we could see (from the changelog and README):

- `photos` (was `image_urls`; `image_url` is gone)
- `visible_to_adopters` (was `show_public` / `is_published`)
- `birthday` (was `age_birthday`) and a new `birthday_estimated`
- `outcome_date` (replaces `adopted_on`)
- `primary_veterinarian_id` (replaces the vet's name)
- `status` now holds the status key (was `custom_status_id`)
- `custom_id`, `updated_at`, `template_id`
- **Workspace custom fields** now sit as plain top-level keys on the pet (before, they were tucked inside `custom_field_data`)
- `microchip_id` is now **internal-only**, returned only if a key with "Read internal pet fields" asks for it

**Privacy point to remember:** because custom fields now sit right beside the normal ones, any pet object we didn't run through the whitelist would carry everything the staff ever typed into a custom field. Our design already prevents that (only `toPublicPet`'s 15 fields leave the Worker), and it **must stay that way**. Changing `image_url`/`image_urls` to `photos` inside `toPublicPet` is a rename, not a new public field. Still, say so in the PR so the reviewer can see no new data goes public. Use a key **without** "Read internal pet fields", and never pass `includeInternal`.

**Photo URLs, not confirmed:** today PawPlacer sends photo *paths* like `images/<id>/p/<file>.webp`, and we add `PAWPLACER_IMAGE_BASE` in front. The 3.x docs never say whether `photos` holds full `https://…` links or the same paths. Our `photo()` helper already handles both, so this likely needs no change. Check it on a preview. If they turn out to be full links, `PAWPLACER_IMAGE_BASE` could later be removed.

## 4. Does it still run on Cloudflare Workers?

**Yes, as far as the docs and code say.**

- The README says it runs "on your server (Node.js, Bun, Deno, and edge runtimes such as Vercel Edge and Cloudflare Workers)" and "has no dependencies".
- I checked the published code. It imports nothing at all, no `node:` modules, and uses only standard web features (`fetch`, `URL`, `AbortController`, `crypto.randomUUID`). So it **doesn't need `nodejs_compat`**. Our `wrangler.toml` turns that on anyway, which is harmless.
- It **refuses to run in a browser** and throws `browser_not_allowed`. The check explicitly treats a Cloudflare Worker as a server (`navigator.userAgent === "Cloudflare-Workers"`), so our Worker won't be mistaken for a browser. That's good for us: the API key can never end up in visitors' browsers.
- **Bundle size:** 1.5.0's main file is about 26 KB, plus its dependency `ky`. 3.1.0's main file is about **56 KB with no dependencies**. Either is tiny next to Cloudflare's Worker size limit.
- **API key from the environment:** 3.x can read `PAWPLACER_API_KEY` from `process.env` by itself. We should keep passing it explicitly as `apiKey: env.PAWPLACER_API_KEY`, which is clearer and works the same.

**One thing to check:** 3.x says it "requires Node.js 22.12 or newer". That applies to the computer that installs and builds the project, not to Cloudflare's runtime. Your own computer has Node 26, which is fine. I **could not confirm** which Node version Cloudflare Workers Builds uses for our deploys. The first preview build after upgrading will show it. If it's older, npm may warn, and we'd set the Node version in the build settings.

## 5. The CLI (`pawplacer-cli`)

It's a separate package with a command called `pawplacer`, installed globally with `npm install -g pawplacer-cli`. It lets someone type commands in a terminal to look at and change PawPlacer data:

- `pawplacer login`, `pawplacer doctor` (checks the key, API version, rate limit and whether sample data is on), `pawplacer guide` (a read-only menu)
- `pawplacer pets list --public-only` shows exactly what the website would show. `-o json` / `-o csv` exports it.
- `pets create/update` with `--dry-run` to check a change without saving
- `--export typescript` / `--export curl` prints the code for a request instead of sending it

**Is it useful to us?** Mildly, as a **debugging tool on your own computer**. For example, `pawplacer pets list --public-only -o json` would show what the 3.x API really returns for our animals, which would settle the photo-URL and adoption-fee questions above. It is **not** something the site needs. It has four dependencies of its own (`chalk`, `commander`, `@inquirer/prompts`, the SDK). Under CLAUDE.md's "no new tools without asking" rule, it should **not** be added to `package.json`.

If you want it, install it **globally on your own machine only**, use a **Read only** key, and keep it out of the repo. Note that `pawplacer login` saves the key in a file in your home folder (`~/.config/pawplacer/credentials.json`), outside the repo, so it can't get committed. It also checks npm for updates once a day (`PAWPLACER_NO_UPDATE_CHECK=1` turns that off). Since any key can also do the same checks with a one-off script, the CLI is a convenience, not a need.

## 6. Keys, auth and access

- **Key types:** keys are made in PawPlacer under **Settings > SDK/API**. They start with `ppk_live_`, and the full key is shown **only once**. There are two kinds: **Read only** (enough for our site) and **Write + read** (needed only for taking applications or changing records). A separate checkbox, **Read internal pet fields**, should stay **off** for the website key.
- **Does our current key keep working with 3.x?** **Not confirmed.** The docs don't say whether keys made before 3.0 work with API version 3. The safe plan is to make a **new Read only key** for the upgrade anyway, since it's least privilege.
- **Production and previews:** the key name stays `PAWPLACER_API_KEY`, so nothing in `wrangler.toml` changes. When a new key is made, it has to be updated in **both** places, as CLAUDE.md describes:
  1. Production: Cloudflare dashboard → the Worker → Variables and secrets (type **Secret**).
  2. Previews: the **Previews Base** tab (type **Secret**, never Text).
  3. Any branch preview that already exists won't pick up the new secret. Delete that preview and push again.
  4. Local: `.dev.vars` (never committed).
  - Suggestion: use **two separate keys**, one for production and one for previews. Then a preview can be shut off without touching the live site.
- **Revoking:** keys can be revoked in the same settings page. The docs don't describe rotating a key without downtime. To be safe: add the new key to Cloudflare first, deploy, check, and only then revoke the old one.
- **Founder access:** making and revoking keys happens in PawPlacer's settings, so whoever does it needs admin rights there. The founder must have admin access in PawPlacer **equal to or greater than the site maintainer's** (a CLAUDE.md rule). Confirm she can see and revoke the website's keys herself. Nothing in 3.0 changes PawPlacer account roles, as far as the docs say.

## 7. New features worth considering later

These come up in the 3.x docs. None is needed for the upgrade itself.

1. **Correct labels from PawPlacer** (`pets.getForm()` + `label()`): "Extra Small", "First-Time Owners" and so on, exactly as the rescue names them, with no hand-kept lists in our code. This also helps with known issue #1.
2. **Search and species filtering on the server** (`species`, `search`), if the Adopt page ever has more animals than one page holds.
3. **Online adoption or foster applications** (`people.create` with an application, plus terms from `contracts.get`). This is a big feature. It needs a **Write + read** key, careful handling of personal data, and a decision by the rescue. The site currently links to an external apply URL.
4. **Showing the rescue's fee rules** (`adoptionFees.list()`) instead of the hand-typed fee list on the Adopt page.
5. **`updatedSince`**, which could let the cache refresh only what changed. That isn't worth it at our size.

No webhooks are mentioned, so the site still has to ask PawPlacer for updates. Our 5-minute cache stays.

## What I couldn't confirm

- Whether `photos` holds full URLs or storage paths (our code handles both)
- The format of `adoption_fee` when it comes from fee rules (text or number), and whether showing rule-based fees is wanted
- Whether one malformed pet makes the whole 3.x list call throw `invalid_response`
- Whether our existing API key works with API version 3
- Which Node version Cloudflare Workers Builds uses
- Exactly which PawPlacer statuses count as "public" for `publicOnly`
- Any end-of-life date for SDK 1.x / the original API format (none was published)
- Anything about the 2.x previews (the changelog doesn't describe them)
- I couldn't find a separate CLI page on pawplacer.com (`/docs/integrations/cli` returned 404). The CLI is covered on the SDK page and in the package README.
- I didn't see the email PawPlacer sent, only the public docs

---

## Suggested follow-up GitHub issues (drafts, not created)

**1. Upgrade `pawplacer-sdk` from 1.5.0 to 3.1.0**
> Rewrite `src/pawplacer.js` for 3.x. Call `pets.listAll({ status: "available", publicOnly: true, limit: 100 })` (or `list` with paging), and drop the `show_public`/`is_sample` checks in favour of `publicOnly`. In `toPublicPet`, build `images` from `photos` (replacing `image_url`/`image_urls`). This renames a source field; it adds no new public field (call that out in the PR). Update `AGE`/`SIZE`/`youngest` handling in `src/index.js` and `site/pages/adopt.html` to the new keys (`baby`, `x_small`, `x_large`). Update tests with 3.x-shaped fixtures, including one malformed record. Pin `3.1.0` exactly and commit the lockfile. Check on a preview: animal count, photos, labels, fees. Closes known issue #2.

**2. Create Read only PawPlacer API keys for production and previews**
> Before or alongside #1. Make two new **Read only** keys (no "Read internal pet fields"). Store them as Secrets in production and Previews Base, recreate any existing branch preview, update `.dev.vars`, then revoke the old key after the live site is checked. Confirm the founder has admin access in PawPlacer and can see and revoke these keys.

**3. Use PawPlacer's own option labels for pet facts**
> After #1. Cache `pets.getForm()` with the pet list and use `label()` (or a small shared helper fed by it) so size, age, good-with and temperament labels match PawPlacer, with one copy of the display logic for both the Worker and the browser. Relates to known issue #1.

**4. Decide which pets and fees the Adopt page shows (content decision, `ready-for-human`)**
> With 3.x, `publicOnly` follows PawPlacer's "public status" plus "Visible to adopters". Should the site show only `available`, or every status PawPlacer treats as public (for example, on hold)? Should rule-based adoption fees appear on pet pages? The rescue decides.

*(Not suggested as an issue: adding `pawplacer-cli` to the project. Use it locally only if wanted.)*

---

## Sources

- npm package page: https://www.npmjs.com/package/pawplacer-sdk (versions, dates, sizes read with `npm view pawplacer-sdk`)
- SDK 3.1.0 README (from npm): https://cdn.jsdelivr.net/npm/pawplacer-sdk@3.1.0/README.md
- SDK changelog, including the 1.x → 3.0 migration table: https://cdn.jsdelivr.net/npm/pawplacer-sdk@3.1.0/CHANGELOG.md and https://github.com/pawplacer/sdk/blob/master/CHANGELOG.md
- SDK published code (imports, browser check, env reading, `photos` type): https://cdn.jsdelivr.net/npm/pawplacer-sdk@3.1.0/dist/index.mjs
- SDK file sizes: https://data.jsdelivr.com/v1/packages/npm/pawplacer-sdk@3.1.0
- PawPlacer official SDK guide (includes "Use the CLI" and "Upgrade from 1.x"): https://www.pawplacer.com/docs/integrations/sdk
- PawPlacer site changelog (Dec 2026 entries on API 3.0, SDK and CLI, internal fields): https://www.pawplacer.com/changelog
- CLI package page and README: https://www.npmjs.com/package/pawplacer-cli (read with `npm view pawplacer-cli`)
- CLI changelog: https://github.com/pawplacer/cli/blob/master/CHANGELOG.md
- Referenced but not read: OpenAPI spec https://www.pawplacer.com/openapi/public-api.yaml
- Not found: https://www.pawplacer.com/docs/integrations/cli (404)
- Current code compared: `src/pawplacer.js`, `src/index.js`, `site/pages/adopt.html`, `package.json`, `wrangler.toml`, and the installed 1.5.0 README in `node_modules/pawplacer-sdk/`
