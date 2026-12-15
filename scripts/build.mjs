// Builds the static site: site/ → dist/. Uses only Node's standard library.
// Run with `npm run build`; `wrangler dev` and `wrangler deploy` also run it automatically (see wrangler.toml).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderPage, fillOrg } from "../src/layout.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function build({ siteDir = path.join(root, "site"), distDir = path.join(root, "dist") } = {}) {
  const read = (rel) => fs.readFileSync(path.join(siteDir, rel), "utf8").replace(/\r\n/g, "\n");
  const header = read("partials/header.html");
  const footer = read("partials/footer.html");

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // Each page file starts with a <title>…</title> line; everything after it is the page body.
  const pages = fs.readdirSync(path.join(siteDir, "pages")).filter((f) => f.endsWith(".html")).sort();
  for (const file of pages) {
    const src = read(`pages/${file}`);
    const m = src.match(/^<title>(.+)<\/title>\n/);
    if (!m) throw new Error(`site/pages/${file}: the first line must be <title>…</title>`);
    const name = file.replace(/\.html$/, "");
    const html = renderPage({
      header,
      footer,
      title: m[1],
      content: fillOrg(src.slice(m[0].length).trimEnd()),
      path: name === "index" ? "/" : "/" + name,
    });
    fs.writeFileSync(path.join(distDir, file), html);
  }

  fs.copyFileSync(path.join(siteDir, "style.css"), path.join(distDir, "style.css"));
  // Page scripts such as labels.js, served at /<name>.js.
  for (const file of fs.readdirSync(siteDir).filter((f) => f.endsWith(".js"))) {
    fs.copyFileSync(path.join(siteDir, file), path.join(distDir, file));
  }
  fs.cpSync(path.join(siteDir, "images"), path.join(distDir, "images"), { recursive: true });
  return pages;
}

// Run the build when this file is executed directly (not when a test imports it).
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const pages = build();
  console.log(`Built ${pages.length} pages into dist/`);
}
