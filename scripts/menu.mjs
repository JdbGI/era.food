// Read only the two published customer documents used by app.era.food.
const api = "https://luyjujqvbrmmtnwynygg.supabase.co/rest/v1/rpc/";
const order = "https://app.era.food/order";
const page = "https://era.food/menu.html";

export async function readMenu(key, request = fetch) {
  if (!/^sb_publishable_[\w-]+$/.test(key ?? "")) throw Error("Missing menu publishable key");
  const signal = AbortSignal.timeout(4500);
  async function read(name) {
    const response = await request(api + name, {
      method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
      body: "{}", signal, redirect: "error", cache: "no-store",
    });
    if (!response.ok) throw Error(`${name} returned ${response.status}`);
    return response.json();
  }
  const [menu, stock] = await Promise.all([read("menu_public_document_v2"), read("menu_public_availability")]);
  return { menu, stock };
}

const bySort = (a, b) => a.sort - b.sort;
const money = pence => (pence / 100).toFixed(2);
const esc = text => String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const dietLabels = { vegetarian: "V", vegan: "VE", gluten_free: "GF" };
const dietTypes = { vegetarian: "VegetarianDiet", vegan: "VeganDiet", gluten_free: "GlutenFreeDiet" };

function publicRow(row, states, fresh) {
  const state = states[row.id]?.state;
  if (state === "off" || state == null) return null;
  if (!["available", "sold_out"].includes(state) || !row.name?.trim() ||
      !Number.isSafeInteger(row.pricePence) || row.pricePence < 0) throw Error("Invalid menu record");
  const diets = row.allergens?.confirmed === true
    ? row.dietary.filter(mark => Object.hasOwn(dietLabels, mark)) : [];
  return {
    name: row.name, description: row.description || "", price: row.pricePence,
    diets, soldOut: fresh && state === "sold_out",
  };
}

export function sectionsFor({ menu, stock }) {
  const availability = stock?.availability;
  if (menu?.schema !== "era.menu.public/1" || menu.currency !== "GBP" ||
      !Number.isSafeInteger(menu.menuVersion) || availability?.schema !== "era.availability/1" ||
      !Number.isSafeInteger(availability.menuVersion) || availability.menuVersion < menu.menuVersion) throw Error("Missing or mismatched menu and availability");
  // During a price review the app can keep serving an older approved menu.
  // Its public stock document then contains only overlapping IDs. Missing means off.
  const fresh = stock.stale === false && stock.ageSeconds < 600;
  const groups = new Map(menu.optionGroups.map(g => [g.id, g]));
  const options = new Map(menu.options.map(o => [o.id, o]));
  function choices(link) {
    const group = groups.get(link.groupId);
    const rows = group.options.toSorted(bySort).flatMap(({ optionId }) => {
      const option = options.get(optionId);
      if (option.noneKind) return [];
      const row = publicRow(option, availability.options, fresh);
      return row ? [row] : [];
    });
    return { name: (link.label || group.name).replace(/\?$/, ""), rows, extra: true };
  }

  const sections = [];
  for (const category of menu.categories.toSorted(bySort)) {
    const active = menu.items.filter(i => i.categoryId === category.id).toSorted(bySort)
      .map(item => ({ item, row: publicRow(item, availability.items, fresh) })).filter(x => x.row);
    if (!active.length) continue;
    // Show shared plate choices just once. Keep item-specific choices under their own dish.
    const shared = category.code === "PLATES"
      ? active[0].item.optionGroups.filter(link => active.every(({ item }) =>
          item.optionGroups.some(l => l.groupId === link.groupId && l.label === link.label)))
      : [];
    const rows = active.map(({ item, row }) => ({
      ...row, choices: item.optionGroups.filter(l => !shared.some(s => s.groupId === l.groupId))
        .sort(bySort).map(choices).filter(g => g.rows.length),
    }));
    sections.push({ name: category.name, hours: category.servedBetween, rows });
    sections.push(...shared.sort(bySort).map(choices).filter(g => g.rows.length));
  }
  if (!sections.length) throw Error("Empty customer menu");
  return sections;
}

function structuredData(sections) {
  const data = {
    "@context": "https://schema.org", "@type": "Menu", "@id": page + "#menu",
    name: "era. menu", url: page, mainEntityOfPage: page, inLanguage: "en-GB",
    publisher: { "@id": "https://era.food/#restaurant" },
    hasMenuSection: sections.map(({ name, rows, extra }) => ({
      "@type": "MenuSection", name,
      hasMenuItem: rows.map(row => ({
        "@type": "MenuItem", name: row.name, description: row.description || undefined,
        suitableForDiet: row.diets.length ? row.diets.map(d => "https://schema.org/" + dietTypes[d]) : undefined,
        offers: extra && !row.price ? undefined : {
          "@type": "Offer", priceCurrency: "GBP", price: money(row.price), url: order,
          availability: row.soldOut ? "https://schema.org/SoldOut" : undefined,
        },
      })),
    })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

function title(row) {
  const marks = row.diets.map(d => `<span class="vgn">(${dietLabels[d]})</span>`).join(" ");
  return esc(row.name) + (marks ? " " + marks : "");
}

function itemHtml(row, extra) {
  const price = extra && !row.price ? "" : `<span class="menu-price">${extra ? "+" : ""}£${money(row.price)}</span>`;
  const description = row.description ? `<span class="menu-description">${esc(row.description)}</span>` : "";
  const details = row.choices?.length ? `<details><summary>Options</summary>${row.choices.map(group =>
    `<p><strong>${esc(group.name)}</strong> ${group.rows.map(o =>
      title(o) + (o.price ? ` (+£${money(o.price)})` : "") + (o.soldOut ? " (sold out)" : "")
    ).join(", ")}</p>`).join("")}</details>` : "";
  const action = row.soldOut ? '<span class="menu-sold">Sold out</span>' :
    '<span class="button-3 btn-76 second smaller"><span class="btn-76-text">Order now</span></span>';
  return `<li><a class="link-men w-inline-block" href="${order}">
    <span class="menu-copy"><span class="text-color-grey">${title(row)}</span>${description}</span>
    ${price}${action}</a>${details}</li>`;
}

export function renderMenu(template, snapshot) {
  const sections = sectionsFor(snapshot);
  const nav = sections.map((s, i) => `<a class="menu-tab" href="#menu-${i}">${esc(s.name)}</a>`).join("");
  const groups = sections.map(({ name, hours, rows, extra }, i) => `
    <section class="men-flex w-layout-vflex" id="menu-${i}">
      <h2 class="menu-sub-tag">${esc(name)}</h2>
      ${hours ? `<p class="menu-times">${esc(hours.from)} - ${esc(hours.until)}</p>` : ""}
      <ul class="menu-card">${rows.map(row => itemHtml(row, extra)).join("\n")}</ul>
      <a class="menu-return" href="#menu">Back to categories ↑</a>
    </section>`).join("\n");
  const legend = sections.some(s => s.rows.some(r => r.diets.length || r.choices?.some(g => g.rows.some(o => o.diets.length))))
    ? '<p class="menu-key">(V) Vegetarian · (VE) Vegan · (GF) Gluten-free. Marks apply to individual items. Your choices can change them.</p>' : "";
  const content = `<nav class="menu-links" aria-label="Menu categories">${nav}</nav>${legend}${groups}`;
  return template.replace("<!-- menu:structured -->", () => structuredData(sections))
    .replace(/<!-- menu:start -->[\s\S]*?<!-- menu:end -->/, () => content);
}
