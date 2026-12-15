import { test } from "node:test";
import assert from "node:assert/strict";
import { publicPets, findPet, allPets } from "../src/pawplacer.js";

const BASE = "https://img.example/public";
const silent = { warn: () => {} };
const good = (over = {}) => ({
  id: "a1b2c3d4-0000-0000-0000-000000000000",
  name: "Hookoo",
  species: "dog",
  visible_to_adopters: true,
  is_sample: false,
  breed: ["Husky"],
  temperaments: ["playful"],
  photos: ["images/a1/p/one.webp", "https://cdn.example/two.webp"],
  description: "A good dog.",
  ...over,
});

test("one bad record never hides the others", () => {
  const raw = [
    good({ id: "1111aaaa", name: "Rex" }),
    null, // not an object
    "garbage", // not an object
    good({ id: undefined, name: "Rex" }), // no id, and shares a name (used to crash slug building)
    good({ id: "", name: "Blank" }), // empty id
    good({ id: "2222bbbb", name: "Rex" }),
  ];
  const pets = publicPets(raw, BASE, silent);
  assert.deepEqual(pets.map((p) => p.id), ["1111aaaa", "2222bbbb"]);
  assert.deepEqual(pets.map((p) => p.slug), ["rex-1111", "rex-2222"]);
});

test("wrong field types are tidied into the shapes the pages expect", () => {
  const [p] = publicPets(
    [good({ breed: "Husky", temperaments: "playful", good_with: null, photos: "images/x.webp", description: 42, name: 7 })],
    BASE,
    silent
  );
  assert.deepEqual(p.breed, ["Husky"]);
  assert.deepEqual(p.temperaments, ["playful"]);
  assert.deepEqual(p.good_with, []);
  assert.deepEqual(p.images, [`${BASE}/images/x.webp`]); // not one "photo" per letter
  assert.equal(p.description, "42");
  assert.equal(p.name, "7");
});

test("hidden and sample animals stay out, as before", () => {
  const pets = publicPets([good({ visible_to_adopters: false }), good({ is_sample: true }), good({ id: "3333cccc", name: "Kayne" })], BASE, silent);
  assert.deepEqual(pets.map((p) => p.name), ["Kayne"]);
});

test("only whitelisted public fields leave the Worker", () => {
  const [p] = publicPets([good({ medical_notes: "private", vet: "private", adopter_email: "private@example.com" })], BASE, silent);
  assert.deepEqual(Object.keys(p).sort(), [
    "adoption_fee", "age_category", "bad_with", "breed", "description", "good_with", "id", "images",
    "name", "sex", "size", "slug", "spayed", "special_needs", "species", "temperaments",
  ]);
});

test("a missing or malformed list from PawPlacer gives an empty list, not a crash", () => {
  assert.deepEqual(publicPets(undefined, BASE, silent), []);
  assert.deepEqual(publicPets({ data: "nope" }, BASE, silent), []);
});

test("skipped records are logged", () => {
  const warnings = [];
  publicPets([null, good({ id: null, name: "Ghost" })], BASE, { warn: (...a) => warnings.push(a) });
  assert.equal(warnings.length, 2);
});

test("findPet still finds animals by slug and by name-plus-id", () => {
  const pets = publicPets([good({ id: "1111aaaa", name: "Rex" }), good({ id: "2222bbbb", name: "Rex" })], BASE, silent);
  assert.equal(findPet(pets, "rex-2222").id, "2222bbbb");
  assert.equal(findPet(pets, "REX-1111").id, "1111aaaa");
  assert.equal(findPet(pets, "nobody"), undefined);
});

test("photos: storage paths get the image base, full links are kept", () => {
  const [p] = publicPets([good()], BASE, silent);
  assert.deepEqual(p.images, [`${BASE}/images/a1/p/one.webp`, "https://cdn.example/two.webp"]);
});

test("PawPlacer's custom and internal fields never reach the public list", () => {
  const [p] = publicPets([good({ microchip_id: "985", intake_date: "2026-01-01", primary_veterinarian_id: "v1", my_custom_field: "staff note", adopted_by: "x" })], BASE, silent);
  for (const k of ["microchip_id", "intake_date", "primary_veterinarian_id", "my_custom_field", "adopted_by", "visible_to_adopters", "is_sample", "photos"]) {
    assert.ok(!(k in p), `${k} must stay private`);
  }
});

// A stand-in for the Workers Cache API, enough for allPets.
function fakeCache() {
  const store = new Map();
  return {
    store,
    async match(req) {
      const e = store.get(req.url);
      return e && new Response(e.body, { headers: e.headers });
    },
    async put(req, res) {
      store.set(req.url, { body: await res.text(), headers: Object.fromEntries(res.headers) });
    },
  };
}
const req = new Request("https://site.example/api/pets");
const env = { PAWPLACER_IMAGE_BASE: BASE };
const ctx = () => {
  const waits = [];
  return { waits, waitUntil: (p) => waits.push(p) };
};
const failing = async () => {
  throw Object.assign(new Error("pets list response.data[3].size must be one of: ..."), { code: "invalid_response" });
};

test("a fresh list comes from PawPlacer, then from the 5-minute cache", async () => {
  const cache = fakeCache();
  const c = ctx();
  const first = await allPets(req, env, c, { cache, load: async () => [good()], log: silent });
  assert.equal(first.source, "pawplacer");
  assert.equal(first.pets[0].name, "Hookoo");
  await Promise.all(c.waits);
  const second = await allPets(req, env, ctx(), { cache, load: failing, log: silent });
  assert.equal(second.source, "cache");
});

test("when PawPlacer fails, the last good list is shown, with a warning", async () => {
  const cache = fakeCache();
  const c = ctx();
  let t = Date.UTC(2026, 11, 14);
  await allPets(req, env, c, { cache, load: async () => [good()], now: () => t, log: silent });
  await Promise.all(c.waits);
  cache.store.delete("https://site.example/__pets"); // the 5-minute copy has expired
  t += 6 * 24 * 60 * 60 * 1000; // six days later
  const warnings = [];
  const r = await allPets(req, env, ctx(), { cache, load: failing, now: () => t, log: { warn: (...a) => warnings.push(a) } });
  assert.equal(r.source, "last-good");
  assert.deepEqual(r.pets.map((p) => p.name), ["Hookoo"]);
  assert.equal(warnings.length, 1);
});

test("a backup list older than 7 days is not shown; the error goes through", async () => {
  const cache = fakeCache();
  const c = ctx();
  let t = Date.UTC(2026, 11, 14);
  await allPets(req, env, c, { cache, load: async () => [good()], now: () => t, log: silent });
  await Promise.all(c.waits);
  cache.store.delete("https://site.example/__pets");
  t += 8 * 24 * 60 * 60 * 1000;
  await assert.rejects(allPets(req, env, ctx(), { cache, load: failing, now: () => t, log: silent }), /must be one of/);
});

test("with no backup at all, the error goes through", async () => {
  await assert.rejects(allPets(req, env, ctx(), { cache: fakeCache(), load: failing, log: silent }), /must be one of/);
});
