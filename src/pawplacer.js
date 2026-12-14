// The only module that talks to PawPlacer: fetching, the public field whitelist, cleanup, slugs and caching.
import { PawPlacerClient } from "pawplacer-sdk";

export const nameSlug = (n) =>
  String(n || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "pet";

// PawPlacer returns photo paths like "images/<id>/p/<file>.webp"; PAWPLACER_IMAGE_BASE (wrangler.toml) is where they live.
function photo(u, base) {
  if (typeof u !== "string" || !u) return null;
  if (/^https:/.test(u)) return u;
  return base ? base.replace(/\/$/, "") + "/" + u.replace(/^\//, "") : null;
}

const text = (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");
// A list of non-empty strings, whatever PawPlacer sends: an array, a single string, or nothing.
const list = (v) => (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim());

// Only these fields are ever sent to the public. Health notes, vet, adopter and internal data stay private.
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
    images: [...new Set([p.image_url, ...list(p.image_urls)])].map((u) => photo(u, base)).filter(Boolean),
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

// Raw PawPlacer records → the public list. One bad record is skipped and logged; it never takes the others down.
export function publicPets(raw, base, log = console) {
  const pets = [];
  for (const p of Array.isArray(raw) ? raw : []) {
    if (!p || typeof p !== "object") {
      log.warn("skipping pet record: not an object");
      continue;
    }
    if (p.show_public !== true || p.is_sample) continue;
    const pet = toPublicPet(p, base);
    if (pet) pets.push(pet);
    else log.warn("skipping pet record: missing id", { name: text(p.name).slice(0, 40) });
  }
  addSlugs(pets);
  return pets;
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

export async function allPets(request, env, ctx) {
  const cache = caches.default;
  const key = new Request(new URL("/__pets", request.url).toString());
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const client = new PawPlacerClient({ apiKey: env.PAWPLACER_API_KEY });
  const result = await client.pets.list({ status: "available", limit: 100 });
  const pets = publicPets(result?.data, env.PAWPLACER_IMAGE_BASE);
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(pets), { headers: { "content-type": "application/json", "cache-control": "public, max-age=300" } })));
  return pets;
}
