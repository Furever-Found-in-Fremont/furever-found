import { test } from "node:test";
import assert from "node:assert/strict";
import { petPage, notFoundPage, unavailablePage } from "../src/render.js";

// One public animal, shaped like the output of toPublicPet() plus its slug.
const animal = (over = {}) => ({
  id: "a1b2c3d4",
  slug: "hookoo",
  name: "Hookoo",
  species: "dog",
  sex: "male",
  size: "x_large",
  breed: ["Husky"],
  age_category: "baby",
  description: "A good dog.\n\nLoves snow.",
  spayed: true,
  adoption_fee: "$125",
  images: ["https://img.example/one.webp"],
  temperaments: ["playful"],
  good_with: ["dogs"],
  bad_with: [],
  special_needs: [],
  ...over,
});

test("pet page shows the animal's facts and warm age label", () => {
  const page = petPage(animal(), "https://site.example");
  assert.equal(page.status, 200);
  assert.equal(page.title, "Hookoo | Adoptable dog | Furever Found in Fremont");
  assert.match(page.content, /<h1>Hookoo<\/h1>/);
  assert.match(page.content, /<dt>Age<\/dt><dd>Puppy<\/dd>/);
  assert.match(page.content, /<dt>Size<\/dt><dd>Extra large<\/dd>/);
  assert.match(page.content, /<p>Loves snow\.<\/p>/);
  assert.match(page.head, /<link rel="canonical" href="https:\/\/site\.example\/adopt\/hookoo">/);
  assert.match(page.head, /og:image/);
});

test("adoption fees are hidden on animal pages for now", () => {
  assert.doesNotMatch(petPage(animal(), "https://site.example").content, /Adoption fee|\$125/);
});

test("a baby cat is a Kitten, and other babies stay Baby", () => {
  assert.match(petPage(animal({ species: "cat" }), "").content, /<dd>Kitten<\/dd>/);
  assert.match(petPage(animal({ species: "rabbit" }), "").content, /<dd>Baby<\/dd>/);
});

test("PawPlacer text is escaped everywhere it appears", () => {
  const bad = "<script>x</script>";
  const page = petPage(animal({ name: bad, description: bad, breed: [bad], temperaments: [bad], images: ['"><x'] }), "https://site.example");
  for (const part of [page.title, page.head, page.content]) assert.doesNotMatch(part, /<script>|"><x/);
  assert.match(page.content, /&lt;script&gt;/);
});

test("an animal with no description or photos still gets a page", () => {
  const page = petPage(animal({ description: "", images: [] }), "https://site.example");
  assert.match(page.content, /still getting to know Hookoo/);
  assert.doesNotMatch(page.head, /og:image/);
});

test("not found and unavailable pages use the right status", () => {
  assert.equal(notFoundPage().status, 404);
  assert.equal(unavailablePage().status, 503);
  assert.match(unavailablePage().content, /try again/);
});
