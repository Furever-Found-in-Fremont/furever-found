import { test } from "node:test";
import assert from "node:assert/strict";
import { publicPets, findPet } from "../src/pawplacer.js";

const BASE = "https://img.example/public";
const silent = { warn: () => {} };
const good = (over = {}) => ({
  id: "a1b2c3d4-0000-0000-0000-000000000000",
  name: "Hookoo",
  species: "dog",
  show_public: true,
  is_sample: false,
  breed: ["Husky"],
  temperaments: ["playful"],
  image_url: "images/a1/p/one.webp",
  image_urls: ["images/a1/p/two.webp"],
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
    [good({ breed: "Husky", temperaments: "playful", good_with: null, image_urls: "images/x.webp", description: 42, name: 7 })],
    BASE,
    silent
  );
  assert.deepEqual(p.breed, ["Husky"]);
  assert.deepEqual(p.temperaments, ["playful"]);
  assert.deepEqual(p.good_with, []);
  assert.deepEqual(p.images, [`${BASE}/images/a1/p/one.webp`, `${BASE}/images/x.webp`]); // not one "photo" per letter
  assert.equal(p.description, "42");
  assert.equal(p.name, "7");
});

test("hidden and sample animals stay out, as before", () => {
  const pets = publicPets([good({ show_public: false }), good({ is_sample: true }), good({ id: "3333cccc", name: "Kayne" })], BASE, silent);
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
