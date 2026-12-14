// The page shell shared by the build (static pages) and the Worker (pet pages).
// The header and footer markup itself lives in site/partials/.
import { ORG } from "./org.js";

// Replace {{org.key}} placeholders with values from org.js. An unknown key is a mistake, so it stops the build.
// Only use this on our own files, never on data from PawPlacer.
export function fillOrg(html) {
  return html.replace(/\{\{org\.(\w+)\}\}/g, (match, key) => {
    if (!(key in ORG)) throw new Error(`Unknown placeholder ${match}. Add "${key}" to src/org.js or fix the spelling.`);
    return ORG[key];
  });
}

// Mark the nav link for the current section, e.g. "/adopt". Only links inside <nav> are touched.
function markCurrent(header, path) {
  if (!path) return header;
  return header.replace(/<nav>[\s\S]*?<\/nav>/, (nav) => nav.replace(`href="${path}"`, `href="${path}" aria-current="page"`));
}

const clean = (s) => s.replace(/\r\n/g, "\n").trim();

// title: already-escaped HTML. head: extra tags for <head>. content: the page body. path: the nav section to highlight.
export function renderPage({ header, footer, title, head = "", content, path }) {
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex, nofollow">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
    `<link rel="stylesheet" href="/style.css">${head}</head><body>\n` +
    `${fillOrg(markCurrent(clean(header), path))}\n${content}\n${fillOrg(clean(footer))}</body></html>`
  );
}
