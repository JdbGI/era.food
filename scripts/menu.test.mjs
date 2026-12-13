import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { readMenu, renderMenu, sectionsFor } from "./menu.mjs";

const template = readFileSync(new URL("../menu.html", import.meta.url), "utf8");
const dataFrom = html => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
function example() {
  return {
    menu: {
      schema: "era.menu.public/1", currency: "GBP", menuVersion: 7,
      categories: [{ id: "a", code: "PLATES", name: "Plates", sort: 10 }],
      items: [{ id: "b", name: "Test plate", pricePence: 1234, description: "Grilled & sliced",
        sort: 1, categoryId: "a", optionGroups: [{ groupId: "g", sort: 1 }] }],
      optionGroups: [{ id: "g", name: "Sides", options: [
        { optionId: "skip", sort: 1 }, { optionId: "c", sort: 2 }, { optionId: "d", sort: 3 },
      ] }],
      options: [{ id: "skip", name: "No sides", noneKind: "clears_group", pricePence: 0 },
        { id: "c", name: "Example side", pricePence: 0 },
        { id: "d", name: "Extra", pricePence: 90 }],
    },
    stock: { stale: false, ageSeconds: 2, availability: {
      schema: "era.availability/1", menuVersion: 7, items: { b: { state: "available" } },
      options: { skip: { state: "available" }, c: { state: "available" }, d: { state: "available" } },
    } },
  };
}

test("published prices, options and names reach both HTML and structured data", () => {
  const doc = example();
  const first = renderMenu(template, doc);
  assert.match(first, /£12\.34/);
  assert.match(first, /Grilled &amp; sliced/);
  assert.match(first, /\+£0\.90/);
  assert.doesNotMatch(first, /No sides|£0\.00|menu-unavailable|menu:start/);
  doc.menu.items[0].pricePence = 1010;
  doc.menu.items[0].name = "New plate";
  doc.menu.items[0].description = "$& <\/script><script>bad()";
  doc.stock.availability.options.d.state = "off";
  const next = renderMenu(template, doc);
  assert.match(next, /£10\.10/);
  assert.match(next, /&lt;\/script&gt;/);
  assert.doesNotMatch(next, /<script>bad|Test plate|£12\.34|£0\.90/);
  const [plate, sides] = dataFrom(next).hasMenuSection;
  assert.equal(plate.hasMenuItem[0].offers.price, "10.10");
  assert.equal(plate.hasMenuItem[0].name, "New plate");
  assert.deepEqual(sides.hasMenuItem.map(x => x.name), ["Example side"]);
});

test("new categories are discovered, disabled items disappear, sold out is temporary", () => {
  const doc = example();
  doc.menu.categories.push({ id: "x", code: "NEW", name: "Specials", sort: 5 });
  doc.menu.items.push({ id: "y", categoryId: "x", name: "Soup", pricePence: 405, optionGroups: [] });
  doc.stock.availability.items.y = { state: "sold_out" };
  doc.stock.availability.items.b.state = "off";
  const html = renderMenu(template, doc);
  assert.match(html, /Sold out/);
  assert.match(html, /schema.org\/SoldOut/);
  assert.doesNotMatch(html, /Test plate|Example side/);
  assert.equal(dataFrom(html).hasMenuSection[0].name, "Specials");
  doc.stock.stale = true;
  assert.doesNotMatch(renderMenu(template, doc), /Sold out|SoldOut/);
});

test("a new option appears only where offered, with dietary labels only when confirmed", () => {
  const doc = example();
  doc.menu.items.push({ id: "new", name: "Special", pricePence: 840, categoryId: "a", optionGroups: [] });
  doc.stock.availability.items.new = { state: "available" };
  doc.menu.options[1].dietary = ["vegan"];
  doc.menu.items[0].dietary = ["vegetarian"];
  const first = renderMenu(template, doc);
  assert.equal((first.match(/Example side/g) ?? []).length, 1);
  assert.doesNotMatch(first, /class="vgn"|suitableForDiet/);
  doc.menu.options[1].allergens = { confirmed: true };
  doc.menu.items[0].allergens = { confirmed: true };
  assert.match(renderMenu(template, doc), /\(VE\).*<\/span>/);
  assert.match(renderMenu(template, doc), /schema.org\/VegetarianDiet/);
});

test("missing, empty, old and malformed results cannot replace a cached menu", () => {
  for (const problem of [d => d.menu = null, d => d.stock = null, d => d.menu.currency = "USD",
    d => d.stock.availability.menuVersion--, d => d.menu.items = [], d => d.menu.items[0].pricePence = -1]) {
    const doc = example();
    problem(doc);
    assert.throws(() => sectionsFor(doc));
  }
  const doc = example();
  doc.stock.availability.menuVersion++;
  delete doc.stock.availability.options.c;
  assert.doesNotMatch(renderMenu(template, doc), /Example side/);
});

test("only the public app reads run, with no credentials or request data from visitors", async () => {
  const doc = example();
  const calls = [];
  const got = await readMenu("sb_publishable_test", async (url, init) => {
    assert.equal(init.body, "{}");
    assert.equal(init.headers.apikey, "sb_publishable_test");
    assert.equal(init.redirect, "error");
    calls.push(new URL(url).pathname);
    return Response.json(url.endsWith("_v2") ? doc.menu : doc.stock);
  });
  assert.deepEqual(got, doc);
  assert.deepEqual(calls, ["/rest/v1/rpc/menu_public_document_v2", "/rest/v1/rpc/menu_public_availability"]);
  await assert.rejects(readMenu("private"), /publishable/);
  await assert.rejects(readMenu("sb_publishable_test", async () => new Response("", {status: 503})), /503/);
});
