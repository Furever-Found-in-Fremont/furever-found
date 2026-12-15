// How an Animal's facts read to visitors. The one copy, shared by:
//  - the Adopt page, in the browser (site/pages/adopt.html loads it as /labels.js)
//  - the Worker's pet pages (src/render.js imports this file)
// No dependencies, so it runs in both places. Plain text only: callers escape or use textContent.

// "dog" → "Dog". Empty stays empty.
export const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");

const AGE = { young: "Young", adult: "Adult", senior: "Senior" };
const SIZE = { xSmall: "Extra small", small: "Small", medium: "Medium", large: "Large", xLarge: "Extra large" };

// The rescue's warm names: a baby dog is a Puppy and a baby cat is a Kitten. Every other baby stays "Baby".
export function ageLabel(p) {
  if (p.age_category === "youngest") return p.species === "cat" ? "Kitten" : p.species === "dog" ? "Puppy" : "Baby";
  return AGE[p.age_category] || cap(p.age_category);
}

export const sizeLabel = (p) => SIZE[p.size] || cap(p.size);
