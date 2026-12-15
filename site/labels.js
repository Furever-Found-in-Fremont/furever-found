// How an Animal's facts read to visitors. The one copy, shared by:
//  - the Adopt page, in the browser (site/pages/adopt.html loads it as /labels.js)
//  - the Worker's pet pages (src/render.js imports this file)
// No dependencies, so it runs in both places. Plain text only: callers escape or use textContent.

// PawPlacer values are snake_case keys: "dog" → "Dog", "first_time_owners" → "First time owners". Empty stays empty.
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1).replace(/_/g, " ") : "");

const AGE = { young: "Young", adult: "Adult", senior: "Senior" };
const SIZE = { x_small: "Extra small", small: "Small", medium: "Medium", large: "Large", x_large: "Extra large" };

// The rescue's warm names: a baby dog is a Puppy and a baby cat is a Kitten. Every other baby stays "Baby".
export function ageLabel(p) {
  if (p.age_category === "baby") return p.species === "cat" ? "Kitten" : p.species === "dog" ? "Puppy" : "Baby";
  return AGE[p.age_category] || cap(p.age_category);
}

export const sizeLabel = (p) => SIZE[p.size] || cap(p.size);
