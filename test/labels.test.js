import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cap, ageLabel, sizeLabel } from "../site/labels.js";

test("baby dogs and cats get the warm names; other babies stay Baby", () => {
  assert.equal(ageLabel({ age_category: "baby", species: "dog" }), "Puppy");
  assert.equal(ageLabel({ age_category: "baby", species: "cat" }), "Kitten");
  assert.equal(ageLabel({ age_category: "baby", species: "rabbit" }), "Baby");
});

test("other age categories, and unknown ones, still read well", () => {
  assert.equal(ageLabel({ age_category: "senior", species: "dog" }), "Senior");
  assert.equal(ageLabel({ age_category: "teen", species: "dog" }), "Teen");
  assert.equal(ageLabel({ age_category: "", species: "dog" }), "");
});

test("sizes read as words", () => {
  assert.equal(sizeLabel({ size: "x_small" }), "Extra small");
  assert.equal(sizeLabel({ size: "medium" }), "Medium");
  assert.equal(sizeLabel({ size: "giant" }), "Giant");
  assert.equal(cap(""), "");
  assert.equal(cap("first_time_owners"), "First time owners");
});

test("the Adopt page uses the shared labels, not its own copy", () => {
  const page = fs.readFileSync(new URL("../site/pages/adopt.html", import.meta.url), "utf8");
  assert.match(page, /from "\/labels\.js"/);
  assert.doesNotMatch(page, /const AGE|function age\(/);
});
