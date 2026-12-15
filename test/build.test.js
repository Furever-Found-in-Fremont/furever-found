import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fillOrg, renderPage } from "../src/layout.js";
import { ORG } from "../src/org.js";
import { build } from "../scripts/build.mjs";

test("fillOrg replaces known placeholders", () => {
  assert.equal(fillOrg("Call {{org.phone}}"), `Call ${ORG.phone}`);
});

test("fillOrg stops on a misspelled placeholder", () => {
  assert.throws(() => fillOrg("{{org.phnoe}}"), /Unknown placeholder/);
});

test("renderPage highlights only the matching nav link, not the logo link", () => {
  const header = '<header><a href="/"><img alt=""></a><nav><a href="/">Home</a><a href="/adopt">Adopt</a></nav></header>';
  const html = renderPage({ header, footer: "<footer></footer>", title: "T", content: "<main></main>", path: "/" });
  assert.match(html, /<a href="\/"><img/);
  assert.match(html, /<nav><a href="\/" aria-current="page">Home<\/a><a href="\/adopt">Adopt<\/a>/);
});

test("the real site builds into complete pages", (t) => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), "ff-dist-"));
  t.after(() => fs.rmSync(distDir, { recursive: true, force: true }));
  const pages = build({ distDir });
  assert.ok(pages.length > 0);
  for (const file of pages) {
    const html = fs.readFileSync(path.join(distDir, file), "utf8");
    assert.equal(html.match(/<header>/g).length, 1, `${file}: one header`);
    assert.equal(html.match(/<footer>/g).length, 1, `${file}: one footer`);
    assert.ok(!html.includes("{{"), `${file}: no unfilled placeholders`);
    assert.ok(!/noindex/i.test(html), `${file}: visible to search engines (no noindex)`);
    assert.ok(!/(href|src)="[a-z0-9-]+\.html"/.test(html), `${file}: links use /page, not page.html`);
    assert.ok(!/(href|src)="(images\/|style\.css)/.test(html), `${file}: asset paths start with /`);
  }
  assert.ok(fs.existsSync(path.join(distDir, "style.css")));
  assert.ok(fs.existsSync(path.join(distDir, "images", "logo.png")));
  assert.ok(fs.existsSync(path.join(distDir, "labels.js")), "shared page script is copied");
});
