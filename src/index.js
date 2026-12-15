// Routing only. Animal data comes from pawplacer.js, page HTML from render.js.
import header from "../site/partials/header.html";
import footer from "../site/partials/footer.html";
import { renderPage } from "./layout.js";
import { allPets, findPet } from "./pawplacer.js";
import { petPage, notFoundPage, unavailablePage } from "./render.js";

// Wrap a page from render.js in the shared header and footer and send it.
const respond = ({ status, title, head, content }) =>
  new Response(renderPage({ header, footer, title, head, content, path: "/adopt" }), {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": status === 200 ? "public, max-age=300" : "no-store" },
  });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;
    try {
      if (pathname === "/api/pets" && request.method === "GET") {
        const species = url.searchParams.get("species");
        const { pets, source } = await allPets(request, env, ctx);
        const list = species ? pets.filter((p) => p.species === species) : pets;
        // x-pets-source: "cache", "pawplacer" or "last-good", so we can see where the list came from.
        return new Response(JSON.stringify({ pets: list }), { headers: { "content-type": "application/json", "cache-control": "public, max-age=60", "x-pets-source": source } });
      }
      if (/^\/adopt\/?$/.test(pathname) && pathname !== "/adopt") return Response.redirect(url.origin + "/adopt", 301);
      const m = pathname.match(/^\/adopt\/([^/]+)\/?$/);
      if (m && request.method === "GET") {
        const { pets } = await allPets(request, env, ctx);
        const pet = findPet(pets, decodeURIComponent(m[1]));
        if (!pet) return respond(notFoundPage());
        if (pathname !== "/adopt/" + pet.slug) return Response.redirect(url.origin + "/adopt/" + pet.slug, 301);
        return respond(petPage(pet, url.origin));
      }
    } catch (err) {
      console.error("worker error", err);
      if (pathname.startsWith("/api/")) return new Response(JSON.stringify({ error: "Animals are unavailable right now." }), { status: 502, headers: { "content-type": "application/json", "cache-control": "no-store" } });
      return respond(unavailablePage());
    }
    return env.ASSETS.fetch(request);
  },
};
