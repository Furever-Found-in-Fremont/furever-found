// The only module that talks to PawPlacer: fetching, the public field whitelist, cleanup, slugs and caching.
import { PawPlacerClient } from "pawplacer-sdk";

export const nameSlug = (n) =>
  String(n || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pet";

// PawPlacer has sent photo paths like "images/<id>/p/<file>.webp"; PAWPLACER_IMAGE_BASE (wrangler.toml) is where they live.
// Full https:// links are used as they are.
function photo(u, base) {
  if (typeof u !== "string" || !u) return null;
  if (/^https:/.test(u)) return u;
  return base ? base.replace(/\/$/, "") + "/" + u.replace(/^\//, "") : null;
}

const text = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
// A list of non-empty strings, whatever PawPlacer sends: an array, a single string, or nothing.
const list = (v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());

// Only these fields are ever sent to the public. Health notes, vet, adopter, custom and internal data stay private.
// Returns null for a record that can't be shown safely (no usable id).
export function toPublicPet(p, base) {
  if (!p || typeof p !== "object") return null;
  const id = text(p.id).trim();
  if (!id) return null;
  return {
    id,
    name: text(p.name).trim(),
    species: text(p.species),
    sex: text(p.sex),
    size: text(p.size),
    breed: list(p.breed),
    age_category: text(p.age_category),
    description: text(p.description),
    spayed: p.spayed === true,
    adoption_fee: text(p.adoption_fee),
    images: [...new Set(list(p.photos))].map((u) => photo(u, base)).filter(Boolean),
    temperaments: list(p.temperaments),
    good_with: list(p.good_with),
    bad_with: list(p.bad_with),
    special_needs: list(p.special_needs),
  };
}

// Name-based slugs; animals that share a name get a short id suffix so links stay unique.
function addSlugs(pets) {
  const count = {};
  pets.forEach((p) => (count[nameSlug(p.name)] = (count[nameSlug(p.name)] || 0) + 1));
  pets.forEach((p) => {
    const base = nameSlug(p.name);
    p.slug = count[base] > 1 ? base + "-" + p.id.slice(0, 4) : base;
  });
}

// Raw PawPlacer records → the public list of Adoptable animals. PawPlacer already leaves out hidden and
// sample records (publicOnly); we check again so a mistake there can never publish one.
// One bad record is skipped and logged; it never takes the others down.
export function publicPets(raw, base, log = console) {
  const pets = [];
  for (const p of Array.isArray(raw) ? raw : []) {
    if (!p || typeof p !== "object") {
      log.warn("skipping pet record: not an object");
      continue;
    }
    if (p.visible_to_adopters !== true || p.is_sample) continue;
    const pet = toPublicPet(p, base);
    if (pet) pets.push(pet);
    else log.warn("skipping pet record: missing id", { name: text(p.name).slice(0, 40) });
  }
  addSlugs(pets);
  return spreadBySpecies(pets);
}

// Mixes species evenly through the list by their share, so the "All" list doesn't open with a long block of dogs.
// With 4 dogs and 2 cats you get dog, cat, dog, dog, cat, dog: never more than 2 dogs in a row.
// How: each animal gets a spot between 0 and 1. The k-th of n animals of one species sits at (k + 0.5) / n,
// so each species is spaced evenly across the whole list. Then everything is sorted by spot.
// Within a species PawPlacer's order is kept, and ties are settled by bigger species first, then by name,
// so the order is the same on every visit (no shuffling).
export function spreadBySpecies(pets) {
  const groups = new Map();
  for (const p of pets) {
    if (!groups.has(p.species)) groups.set(p.species, []);
    groups.get(p.species).push(p);
  }
  const placed = [];
  for (const [species, group] of groups) {
    group.forEach((pet, k) => placed.push({ pet, species, size: group.length, spot: (k + 0.5) / group.length }));
  }
  placed.sort((a, b) => a.spot - b.spot || b.size - a.size || (a.species < b.species ? -1 : a.species > b.species ? 1 : 0));
  return placed.map((x) => x.pet);
}

export function findPet(pets, raw) {
  const s = String(raw).toLowerCase();
  let m = pets.find((p) => p.slug === s);
  if (!m) {
    const t = s.match(/^(.*)-([0-9a-f]{4})$/);
    if (t) m = pets.find((p) => nameSlug(p.name) === t[1] && p.id.startsWith(t[2]));
  }
  return m;
}

// Every Adoptable animal, from all pages. Status "available" keeps the site's meaning of Adoptable;
// publicOnly makes PawPlacer drop hidden and sample records before paging.
async function fetchRaw(env) {
  const client = new PawPlacerClient({ apiKey: env.PAWPLACER_API_KEY });
  const raw = [];
  for await (const p of client.pets.listAll({ status: "available", publicOnly: true, limit: 100 })) raw.push(p);
  return raw;
}

const FRESH_SECONDS = 5 * 60; // how long a list is reused before asking PawPlacer again
const LAST_GOOD_SECONDS = 7 * 24 * 60 * 60; // how long the backup list may be shown (docs/adr/0001)

// The public list, cached for 5 minutes. If PawPlacer fails (an outage, or SDK 3 rejecting the whole list over
// one odd record), the last list that loaded fine is shown for up to 7 days, with a warning in the logs.
// See docs/adr/0001-sdk3-with-last-good-list.md.
// Returns { pets, source }; source is "cache", "pawplacer" or "last-good", sent as a header so we can see which one served.
export async function allPets(request, env, ctx, { cache = caches.default, load = fetchRaw, now = Date.now, log = console } = {}) {
  const freshKey = new Request(new URL("/__pets", request.url).toString());
  const lastGoodKey = new Request(new URL("/__pets-last-good", request.url).toString());
  const hit = await cache.match(freshKey);
  if (hit) return { pets: await hit.json(), source: "cache" };

  let pets;
  try {
    pets = publicPets(await load(env), env.PAWPLACER_IMAGE_BASE, log);
  } catch (err) {
    const backup = await cache.match(lastGoodKey);
    const savedAt = Number(backup?.headers.get("x-saved-at"));
    if (backup && now() - savedAt <= LAST_GOOD_SECONDS * 1000) {
      log.warn("PawPlacer failed; showing the last good list", { savedAt: new Date(savedAt).toISOString(), code: err?.code, message: err?.message });
      return { pets: await backup.json(), source: "last-good" };
    }
    throw err;
  }

  const body = JSON.stringify(pets);
  const save = (key, seconds, extra = {}) =>
    cache.put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": `public, max-age=${seconds}`, ...extra } }));
  ctx.waitUntil(Promise.all([save(freshKey, FRESH_SECONDS), save(lastGoodKey, LAST_GOOD_SECONDS, { "x-saved-at": String(now()) })]));
  return { pets, source: "pawplacer" };
}
