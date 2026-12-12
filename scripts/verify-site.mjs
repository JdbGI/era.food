import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const protectedRoutes = {
  "menuqr/index.html": "8433d22c72b8b5a6906db56d2d36b3fc4d77482099e3055d9e45bb2099f011d0",
  "t1/index.html": "1ab0b9c751e0e0194bbec426dc11481af18e714bfd68946093227cf6ced7a835",
  "t2/index.html": "c632989c762856a863b54068478c801fbc6e1cc42b12f0e2c9dfecaf15847ed2",
  "t3/index.html": "b55d6f088df38383cb1dbca60a2697b6621fbdcc0aa93011fa0793c04aa4aac0",
  "t4/index.html": "d4b9f412a01f3efa374f7575a5ebe72dc5fe83a434f7a6787edea212b972100d",
  "t5/index.html": "35cec893a0d603e02d73e66ad8310304e2f243de47ae2378d3140a3d181bb82f",
  "t6/index.html": "2eef3e80196a75f07bb5c32eba1b5099fad4b531d3917a54f3aeb4ace56ee752",
  "t7/index.html": "6557418db68ef1b65f7ecbdf8e716fa914abc4fe51b2b87cc4054f547e7fb50c",
  "outqr/index.html": "8433d22c72b8b5a6906db56d2d36b3fc4d77482099e3055d9e45bb2099f011d0",
};

const controlPages = [
  "control/index.html",
  "control/privacy-policy.html",
  "control/end-user-license-agreement.html",
  "control/disconnected.html",
];
const indexablePages = [
  "index.html",
  "menu.html",
  "visit.html",
  "about.html",
  "corporate.html",
  "healthy-office-lunch.html",
  "lunch-club.html",
];
const pages = [
  ...indexablePages,
  "loyalty.html",
  "404.html",
  "401.html",
  ...controlPages,
];
const publicPages = [...indexablePages, ...controlPages];
const siteOrigin = "https://era.food/";
const failures = [];

for (const [file, expected] of Object.entries(protectedRoutes)) {
  const content = await readFile(resolve(root, file));
  const actual = createHash("sha256").update(content).digest("hex");
  if (actual !== expected) failures.push(`${file}: protected QR route changed`);
}

for (const page of pages) {
  const pagePath = resolve(root, page);
  const content = await readFile(pagePath, "utf8");
  if (!/<html\b[^>]*\blang="en"/i.test(content)) failures.push(`${page}: missing lang="en"`);
  if (!/<meta\b[^>]*name="viewport"/i.test(content)) failures.push(`${page}: missing viewport metadata`);
  if (!["404.html", "401.html"].includes(page) && !/<link\b[^>]*rel="canonical"/i.test(content)) failures.push(`${page}: missing canonical link`);

  const mains = content.match(/<main\b/gi) || [];
  if (mains.length !== 1) failures.push(`${page}: expected one main landmark, found ${mains.length}`);

  for (const match of content.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      JSON.parse(match[1]);
    } catch {
      failures.push(`${page}: invalid JSON-LD`);
    }
  }

  for (const match of content.matchAll(/\b(?:href|src)="([^"]+)"/gi)) {
    const reference = match[1];
    if (/^(?:#|[a-z]+:|\/\/)/i.test(reference)) continue;
    const clean = reference.split(/[?#]/, 1)[0];
    if (!clean) continue;
    let target = clean.startsWith("/") ? resolve(root, `.${clean}`) : resolve(dirname(pagePath), clean);
    if (clean.endsWith("/")) target = resolve(target, "index.html");
    try {
      await access(target);
    } catch {
      failures.push(`${page}: missing local target ${reference}`);
    }
  }

  for (const match of content.matchAll(/<a\b[^>]*href="#"[^>]*>/gi)) {
    if (!/\bid="(?:close|mobile-menu-trig)"/i.test(match[0])) failures.push(`${page}: placeholder link ${match[0]}`);
  }

  const ids = [...content.matchAll(/\bid="([^"]+)"/gi)].map((match) => match[1]);
  const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  if (duplicateIds.length) failures.push(`${page}: duplicate ids ${duplicateIds.join(", ")}`);

  if (/Visit\.html/.test(content)) failures.push(`${page}: uppercase Visit.html reference`);
}

for (const page of publicPages) {
  const content = await readFile(resolve(root, page), "utf8");
  const headings = content.match(/<h1\b/gi) || [];
  if (headings.length !== 1) failures.push(`${page}: expected one h1, found ${headings.length}`);
}

for (const page of controlPages) {
  const content = await readFile(resolve(root, page), "utf8");
  if (!/Barton Solutions Limited/.test(content)) failures.push(`${page}: legal operator missing`);
  if (!/Intuit and QuickBooks are registered trademarks of Intuit Inc\. Used with permission\./.test(content)) failures.push(`${page}: required Intuit trademark notice missing`);
  if (/LEGAL OPERATOR|REGISTERED OR PRINCIPAL|legal draft|must not be published/i.test(content)) failures.push(`${page}: unresolved legal placeholder or draft warning`);
  if (/quickbooks\.era\.food/i.test(content)) failures.push(`${page}: Intuit brand used in proposed host name`);
  if (/action=["']\/api\/quickbooks/i.test(content)) failures.push(`${page}: callback action incorrectly points at era.food`);
}

const privacyNotice = await readFile(resolve(root, "control/privacy-policy.html"), "utf8");
if (!/individual OpenAI account/.test(privacyNotice)) failures.push("control privacy: Personal-account boundary missing");
if (!/gra\.gi\/data-protection\/complaints/.test(privacyNotice)) failures.push("control privacy: GRA complaint route missing");
if (!/no later than 30 days afterward/.test(privacyNotice)) failures.push("control privacy: Codex retention limit missing");

// SEO checks for the indexable marketing pages: metadata, canonicals, sitemap and FAQ schema.
const sitemap = await readFile(resolve(root, "sitemap.xml"), "utf8");
const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const decodeText = (text) =>
  text
    .replace(/&#x27;|&#39;|\u2019/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const metaContent = (content, attribute, value) => {
  const tag = [...content.matchAll(/<meta\b[^>]*>/gi)].map((match) => match[0]).find((candidate) =>
    new RegExp(`\\b${attribute}="${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`, "i").test(candidate),
  );
  return tag?.match(/\bcontent="([^"]*)"/i)?.[1];
};

for (const page of indexablePages) {
  const content = await readFile(resolve(root, page), "utf8");
  const canonicalUrl = `${siteOrigin}${page === "index.html" ? "" : page}`;
  const title = decodeText(content.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "");
  if (!title) failures.push(`${page}: missing <title>`);
  else if (title.length > 70) failures.push(`${page}: title is ${title.length} characters (keep it to 70)`);

  const description = decodeText(metaContent(content, "name", "description") ?? "");
  if (!description) failures.push(`${page}: missing meta description`);
  else if (description.length < 50 || description.length > 175) failures.push(`${page}: meta description is ${description.length} characters (aim for 50-175)`);

  const canonical = content.match(/<link\b[^>]*rel="canonical"[^>]*>/i)?.[0]?.match(/\bhref="([^"]+)"/i)?.[1];
  if (canonical !== canonicalUrl) failures.push(`${page}: canonical is ${canonical}, expected ${canonicalUrl}`);

  const robots = metaContent(content, "name", "robots") ?? "";
  if (/noindex/i.test(robots)) failures.push(`${page}: indexable page carries noindex`);

  for (const property of ["og:title", "og:description", "og:image", "og:url"]) {
    if (!metaContent(content, "property", property)) failures.push(`${page}: missing ${property}`);
  }
  if (metaContent(content, "property", "og:url") !== canonicalUrl) failures.push(`${page}: og:url does not match the canonical`);
  if (!sitemapUrls.includes(canonicalUrl)) failures.push(`${page}: ${canonicalUrl} missing from sitemap.xml`);

  for (const match of content.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt=/i.test(match[0])) failures.push(`${page}: image without alt attribute ${match[0].slice(0, 80)}`);
  }

  const visibleText = decodeText(content.replace(/<script\b[\s\S]*?<\/script>/gi, " ").replace(/<style\b[\s\S]*?<\/style>/gi, " "));
  for (const match of content.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(match[1]);
    } catch {
      continue;
    }
    const nodes = Array.isArray(data["@graph"]) ? data["@graph"] : [data];
    for (const node of nodes) {
      if (node["@type"] !== "FAQPage") continue;
      for (const question of node.mainEntity ?? []) {
        const name = decodeText(question.name ?? "");
        if (!visibleText.includes(name)) failures.push(`${page}: FAQ schema question is not visible on the page: ${name}`);
      }
    }
  }
}

for (const url of sitemapUrls) {
  const page = url === siteOrigin ? "index.html" : url.replace(siteOrigin, "");
  if (!indexablePages.includes(page)) failures.push(`sitemap.xml: ${url} is not an indexable page`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else {
  console.log(`Verified ${Object.keys(protectedRoutes).length} protected QR routes and ${pages.length} site pages, including ${controlPages.length} Control pages and SEO metadata on ${indexablePages.length} indexable pages.`);
}
