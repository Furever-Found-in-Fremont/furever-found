// HTML for the Worker's own pages: one animal's page, "not found", and "unavailable".
// Each function returns the pieces of a page: { status, title, head, content }.
// index.js wraps them in the shared header and footer (layout.js), so this file never needs the partials
// and its tests can run in plain Node.
import { ORG } from "./org.js";

// Escape every value from PawPlacer before it goes into HTML.
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Display labels. These still have a copy in site/pages/adopt.html (known issue #1).
const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : "");
const AGE = { young: "Young", adult: "Adult", senior: "Senior" };
const SIZE = { xSmall: "Extra small", small: "Small", medium: "Medium", large: "Large", xLarge: "Extra large" };
const ageLabel = (p) =>
  p.age_category === "youngest" ? (p.species === "cat" ? "Kitten" : p.species === "dog" ? "Puppy" : "Baby") : AGE[p.age_category] || cap(p.age_category);

// p: one public animal from pawplacer.js. origin: the site's address, e.g. "https://example.org".
export function petPage(p, origin) {
  const canon = origin + "/adopt/" + p.slug;
  const kind = p.species === "cat" ? "cat" : p.species === "dog" ? "dog" : "pet";
  const facts = [
    ["Species", cap(p.species)], ["Breed", p.breed.join(", ")], ["Sex", cap(p.sex)], ["Age", ageLabel(p)],
    ["Size", SIZE[p.size] || cap(p.size)], ["Spayed/neutered", p.spayed ? "Yes" : ""], ["Adoption fee", p.adoption_fee],
  ].filter(([, v]) => v);
  const paras = p.description.split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  const summary = p.description ? p.description.replace(/\s+/g, " ").slice(0, 200) : `${p.name} is an adoptable ${kind} at Furever Found in Fremont in Riverton, Wyoming.`;
  const list = (label, arr) => (arr.length ? `<h3>${label}</h3><ul class="chips">${arr.map((x) => `<li>${esc(cap(x))}</li>`).join("")}</ul>` : "");
  const head = [
    `<link rel="canonical" href="${esc(canon)}">`,
    `<meta name="description" content="${esc(summary)}">`,
    `<meta property="og:type" content="website"><meta property="og:site_name" content="Furever Found in Fremont">`,
    `<meta property="og:title" content="${esc("Meet " + p.name)}"><meta property="og:description" content="${esc(summary)}">`,
    `<meta property="og:url" content="${esc(canon)}">`,
    p.images[0] ? `<meta property="og:image" content="${esc(p.images[0])}"><meta name="twitter:card" content="summary_large_image">` : "",
  ].join("");
  const subject = encodeURIComponent("Adoption inquiry: " + p.name);
  const content = `<main class="wide"><p class="back"><a href="/adopt">&larr; All adoptable animals</a></p>
<div class="petpage"><div class="gallery">${p.images.map((u) => `<img src="${esc(u)}" alt="${esc(p.name)}" loading="lazy">`).join("")}</div>
<div><h1>${esc(p.name)}</h1><dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
${paras.length ? paras.map((x) => `<p>${esc(x)}</p>`).join("") : `<p>We&rsquo;re still getting to know ${esc(p.name)}. Call us to learn more.</p>`}
${list("Personality", p.temperaments)}${list("Good with", p.good_with)}${list("Not good with", p.bad_with)}${list("Special needs", p.special_needs)}
<div class="note"><strong>Interested in ${esc(p.name)}?</strong> Adoption starts with an application, and we aim to respond within 24 to 48 hours. Visits are by appointment only.<br>
<a class="btn" href="${ORG.applyUrl}">Apply to adopt</a><a class="btn alt" href="mailto:${ORG.email}?subject=${subject}">Email us</a><a class="btn alt" href="tel:${ORG.phoneTel}">Call ${ORG.phone}</a></div>
<p class="share"><button type="button" onclick="navigator.clipboard.writeText(location.href).then(()=>this.textContent='Link copied!')">Copy link</button>
<a href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(canon)}">Share on Facebook</a></p></div></div></main>`;
  return { status: 200, title: esc(`${p.name} | Adoptable ${kind} | Furever Found in Fremont`), head, content };
}

export const notFoundPage = () => ({
  status: 404,
  title: "Animal not found | Furever Found in Fremont",
  head: "",
  content: `<main><h1>We couldn&rsquo;t find that animal</h1><p>They may have found their forever home! See who is available now.</p><p><a class="btn" href="/adopt">Meet adoptable animals</a></p></main>`,
});

export const unavailablePage = () => ({
  status: 503,
  title: "Temporarily unavailable | Furever Found in Fremont",
  head: "",
  content: `<main><h1>Animals are unavailable right now</h1><p>Please try again in a few minutes, or call us at ${ORG.phone}.</p></main>`,
});
