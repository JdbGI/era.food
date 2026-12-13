import { readFileSync } from "node:fs";
import { readMenu, renderMenu } from "../scripts/menu.mjs";

const template = readFileSync("menu.html", "utf8");

export default async function menu(request, response) {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    return response.status(405).end();
  }
  try {
    const snapshot = await readMenu(process.env.ERA_MENU_PUBLISHABLE_KEY);
    const html = renderMenu(template, snapshot);
    response.setHeader("X-Era-Menu-Version", String(snapshot.menu.menuVersion));
    response.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-if-error=3600");
    response.status(200).end(request.method === "HEAD" ? undefined : html);
  } catch (error) {
    console.error("Customer menu unavailable", error.message);
    // A failed refresh must never replace a good cached menu with an empty one.
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Retry-After", "60");
    response.status(503).end(request.method === "HEAD" ? undefined : template);
  }
}
