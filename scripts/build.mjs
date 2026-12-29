// Builds the parts of the website that come from the inventory in the STS management system:
//   - one page per truck under /trucks/
//   - the truck list written into inventory.html, the home page and the Indiana landing page
//   - sitemap.xml
// It runs on GitHub (see .github/workflows/build.yml) on a schedule and on every change, so a truck listed in the
// management system gets its own page without anyone touching the website. Running it twice changes nothing.
//
// Keep the card markup here in step with card() in site.js: the browser redraws the list with live data.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { execSync } from "node:child_process";

const SITE = "https://ststrucksales.com";
const FEED = process.env.INVENTORY_URL || "https://sts-dealer.matt-c78.workers.dev/api/public/inventory";
const PHONE = "765.615.3322", TEL = "+17656153322", DEALER = "Supreme Truck Sales", PLACE = "Anderson, Indiana";
const today = new Date().toISOString().slice(0, 10);

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const miles = (n) => Number(n).toLocaleString("en-US");
const title = (u) => [u.year, u.make, u.model].filter(Boolean).join(" ");
const slug = (u) => [u.year, u.make, u.model, u.stock_no || "unit-" + u.id].filter(Boolean).join(" ").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const pagePath = (u) => `trucks/${slug(u)}.html`;
const isSoon = (u) => u.status === "Coming Soon";
const small = (u) => (u.thumbs && u.thumbs.length === u.photos.length ? u.thumbs : u.photos);
const priceText = (u) => (u.sold ? "Sold" : u.price != null ? money(u.price) : isSoon(u) ? "Price to be announced" : "Call for price");
const between = (html, name, inner) => { const a = `<!--${name}:start-->`, b = `<!--${name}:end-->`, i = html.indexOf(a), j = html.indexOf(b); if (i < 0 || j < 0) throw new Error(`marker ${name} missing`); return html.slice(0, i + a.length) + inner + html.slice(j); };
const save = (file, text) => { if (existsSync(file) && readFileSync(file, "utf8") === text) return false; writeFileSync(file, text); return true; };

// ---------- the inventory ----------
async function loadFeed() {
  if (process.env.INVENTORY_FILE) return JSON.parse(readFileSync(process.env.INVENTORY_FILE, "utf8"));
  const r = await fetch(FEED, { headers: { accept: "application/json" } });
  if (!r.ok) throw new Error("inventory feed answered " + r.status);
  return r.json();
}
let feed;
try { feed = await loadFeed(); if (!Array.isArray(feed.units)) throw new Error("inventory feed has no list of trucks"); }
catch (e) { console.error("Could not read the inventory, so nothing was changed:", e.message); process.exit(0); } // never wipe the site because the feed was down

mkdirSync("trucks", { recursive: true });
const stateFile = "trucks/manifest.json";
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : { units: {} };
const soldIds = new Set((feed.sold_ids || []).map(Number)), live = new Map(feed.units.map((u) => [u.id, u]));

// Trucks on the feed are current. A truck that has left the feed stays as a SOLD page only when the management system
// confirms it was sold; one that was simply taken off the website (for example a lease truck that went back out) is removed.
for (const u of feed.units) {
  const old = state.units[u.id] || {};
  state.units[u.id] = { ...u, sold: false, path: old.path && old.sold === false ? old.path : pagePath(u), first_seen: old.first_seen || today, lastmod: old.lastmod || today, lead: old.lead || "" };
}
for (const [id, u] of Object.entries(state.units)) {
  if (live.has(Number(id))) continue;
  if (u.sold || soldIds.has(Number(id))) { if (!u.sold) { u.sold = true; u.sold_on = today; } }
  else { if (existsSync(u.path)) unlinkSync(u.path); delete state.units[id]; console.log("removed", u.path); }
}
// Keep one copy of each truck's lead photo on this site, so a sold truck's page still has its picture.
mkdirSync("trucks/img", { recursive: true });
for (const u of Object.values(state.units)) {
  if (u.sold || !u.photos || !u.photos.length || process.env.INVENTORY_FILE) continue;
  const file = `trucks/img/${u.id}.jpg`;
  if (u.lead === u.photos[0] && existsSync(file)) continue;
  try { const r = await fetch(u.photos[0]); if (r.ok) { writeFileSync(file, Buffer.from(await r.arrayBuffer())); u.lead = u.photos[0]; } } catch { /* try again next run */ }
}

// ---------- shared page frame (taken from inventory.html so the header, menu and footer always match) ----------
const invSrc = readFileSync("inventory.html", "utf8");
const frameTop = invSrc.slice(0, invSrc.indexOf('<main id="main">')), frameEnd = invSrc.slice(invSrc.indexOf("</main>"));
function frame({ path, pageTitle, desc, image, ld, robots }) {
  let h = frameTop
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(pageTitle)}</title>\n<base href="/">`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(desc)}">${robots ? `\n<meta name="robots" content="${robots}">` : ""}`)
    .replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${SITE}/${path}">`)
    .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(pageTitle)}">`)
    .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(desc)}">`)
    .replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${SITE}/${path}">`)
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(image || SITE + "/og.png")}">`)
    .replace(/<meta property="og:type" content="[^"]*">/, `<meta property="og:type" content="product">`)
    .replace(/<script type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>\n?/g, "")
    .replace(/<link rel="preload" as="fetch"[^>]*>\n?/, "")
    .replace('href="#main"', `href="${path}#main"`);
  h = h.replace("</head>", ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, "\\u003c")}</script>\n`).join("") + "</head>");
  return h;
}

// ---------- one page per truck ----------
const CHEV = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function truckPage(u) {
  const t = title(u), path = u.path, sold = !!u.sold, soon = isSoon(u);
  const photos = sold ? (existsSync(`trucks/img/${u.id}.jpg`) ? [`trucks/img/${u.id}.jpg`] : []) : u.photos, thumbs = sold ? photos : small(u);
  const alt = (i) => `${t}${u.stock_no ? " stock #" + u.stock_no : ""} photo ${i + 1}`;
  const engine = [u.engine, u.hp ? u.hp + " HP" : ""].filter(Boolean).join(" ");
  const pageTitle = `${t} for Sale in ${PLACE} | ${DEALER}${sold ? " — SOLD" : ""}`;
  const desc = sold ? `${t}${u.stock_no ? ", stock #" + u.stock_no : ""}: this truck has been sold. See the used semi trucks currently for sale at ${DEALER} in ${PLACE}, or call ${PHONE}.`
    : [[t, engine, u.transmission, u.mileage != null ? miles(u.mileage) + " miles" : "", u.price != null ? money(u.price) : ""].filter(Boolean).join(", ") + ".", `Used semi truck ${soon ? "coming soon" : "for sale"} in ${PLACE} at ${DEALER}.`, `Showings by appointment — call ${PHONE}.`].join(" ");
  const specs = [["Stock number", u.stock_no], ["Mileage", u.mileage != null ? miles(u.mileage) + " miles" : ""], ["Cab", u.config], ["Engine", u.engine], ["Horsepower", u.hp ? u.hp + " HP" : ""], ["Transmission", u.transmission], ["Axles", u.axle], ["Rear ratio", u.ratio], ["Suspension", u.suspension], ["Wheelbase", u.wheelbase], ["Tires and wheels", u.tires], ["Color", u.color], ["VIN (last 6)", u.vin ? String(u.vin).slice(-6) : ""]].filter((s) => s[1] != null && s[1] !== "");
  const abs = (p) => (/^https?:/.test(p) ? p : `${SITE}/${p}`);
  const vehicle = { "@context": "https://schema.org", "@type": "Vehicle", name: t, url: `${SITE}/${path}`, sku: u.stock_no || undefined, vehicleModelDate: u.year ? String(u.year) : undefined,
    manufacturer: u.make ? { "@type": "Brand", name: u.make } : undefined, brand: u.make ? { "@type": "Brand", name: u.make } : undefined, model: u.model || undefined,
    mileageFromOdometer: u.mileage != null ? { "@type": "QuantitativeValue", value: u.mileage, unitCode: "SMI" } : undefined,
    vehicleEngine: engine ? { "@type": "EngineSpecification", name: engine } : undefined, vehicleTransmission: u.transmission || undefined, color: u.color || undefined,
    itemCondition: "https://schema.org/UsedCondition", description: u.description || undefined, image: photos.length ? photos.slice(0, 8).map(abs) : undefined,
    // An offer is only stated when there is a real price. A sold truck keeps its page and says so.
    offers: sold ? { "@type": "Offer", availability: "https://schema.org/SoldOut", priceCurrency: "USD", price: u.price != null ? u.price : undefined, seller: { "@id": SITE + "/#dealer" }, url: `${SITE}/${path}` }
      : u.price != null ? { "@type": "Offer", price: u.price, priceCurrency: "USD", availability: soon ? "https://schema.org/PreOrder" : u.status === "Sale Pending" ? "https://schema.org/LimitedAvailability" : "https://schema.org/InStock", itemCondition: "https://schema.org/UsedCondition", seller: { "@id": SITE + "/#dealer" }, url: `${SITE}/${path}` } : undefined };
  if (sold && u.price == null) delete vehicle.offers.price;
  const crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" }, { "@type": "ListItem", position: 2, name: "Trucks for sale", item: SITE + "/inventory.html" }, { "@type": "ListItem", position: 3, name: t, item: `${SITE}/${path}` }] };
  const gallery = photos.length
    ? `<div class="gwrap"><div class="gal" data-gal="${u.id}" data-i="0"><div class="trk">${photos.map((p, i) => `<img ${i ? "data-src" : "src"}="${esc(p)}" alt="${esc(alt(i))}" decoding="async" draggable="false"${i ? "" : ' fetchpriority="high"'}>`).join("")}</div>${photos.length > 1 ? `<button type="button" class="pnav prev" data-nav="-1" aria-label="Previous photo">${CHEV(-1)}</button><button type="button" class="pnav next" data-nav="1" aria-label="Next photo">${CHEV(1)}</button>` : ""}</div>${photos.length > 1 ? `<div class="thumbs">${thumbs.map((p, i) => `<button class="${i ? "" : "on"}" data-photo="${i}" aria-label="Photo ${i + 1}"><img src="${esc(p)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}</div>`
    : `<div class="gal nophoto">Photos coming soon</div>`;
  const form = `<form data-lead data-unit="${u.id}">
    <div class="two"><label>First name <span class="req" aria-hidden="true">*</span><input name="first_name" required autocomplete="given-name"></label><label>Last name <span class="req" aria-hidden="true">*</span><input name="last_name" required autocomplete="family-name"></label></div>
    <label>Phone <span class="req" aria-hidden="true">*</span><input name="phone" required inputmode="tel" autocomplete="tel"></label>
    <label>Email <span class="req" aria-hidden="true">*</span><input name="email" type="email" required autocomplete="email"></label>
    <fieldset class="pick" data-pick hidden><legend>Interested in other trucks too? Tick them</legend><div class="picklist"></div></fieldset>
    <label>Message (optional)<textarea name="message" rows="3"></textarea></label>
    <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="reqnote"><span class="req" aria-hidden="true">*</span> Required</p><div class="msg" role="status"></div><button class="btn">Send inquiry</button>
    <p class="consent">By sending this form you agree that we may contact you by phone, text or email about your inquiry. See our <a href="privacy.html">privacy policy</a>.</p></form>`;
  const body = `<main id="main" class="unitpage" data-unit-page="${u.id}"${sold ? " data-sold" : ""}>
<div class="page-head"><div class="wrap">
  <p class="crumbs"><a href="inventory.html">Trucks for sale</a> <span aria-hidden="true">/</span> ${esc(t)}</p>
  <h1>${esc(t)}</h1><p class="lede">${u.stock_no ? `Stock #${esc(u.stock_no)} · ` : ""}Used semi truck ${sold ? "sold by" : soon ? "coming soon to" : "for sale at"} ${DEALER} in ${PLACE}</p></div></div><div class="oline"></div>
${sold ? `<div class="soldbar" role="status"><div class="wrap"><b>Sold.</b> This truck is no longer available. <a href="inventory.html">See the trucks we have for sale now</a></div></div>` : `<div class="soldbar" data-gone hidden role="status"><div class="wrap"><b>No longer listed.</b> This truck has come off our inventory. <a href="inventory.html">See the trucks we have for sale now</a></div></div>`}
<section><div class="wrap"><div class="cols">
  <div>
    ${gallery}
    ${u.description ? `<h2>About this truck</h2><p class="pre">${esc(u.description)}</p>` : ""}
    ${u.features && u.features.length ? `<h2>Features</h2><ul>${u.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
    ${u.warranty ? `<h2>Warranty</h2><p class="pre">${esc(u.warranty)}</p>` : ""}
  </div>
  <div>
    <div class="price uprice" data-live-price>${esc(priceText(u))}</div>
    <p class="ustatus" data-live-status>${sold ? "Sold" : soon ? "<b>Coming soon.</b> This truck is not for sale yet. Send the form and we will contact you when it is ready." : u.status === "Available" ? "Available" : `<b>${esc(u.status)}</b>`}</p>
    <h2>Specifications</h2>
    <table class="spectable"><tbody>${specs.map(([k, v]) => `<tr><th scope="row">${k}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>
    ${sold ? `<div class="ucta"><h2>Looking for a truck like this?</h2><p>Tell us what you need and we will contact you when a match comes in.</p><p><a class="btn" href="inventory.html">See current inventory</a> <a class="btn line" href="contact.html">Tell us what you need</a></p></div>`
      : `<div class="ucta"><h2>${soon ? "Tell me when it arrives" : "Ask about this truck"}</h2>
      <p>Showings are by appointment. Call first so the truck is ready, and we will tell you where it is when you book.</p>
      <p><a class="btn" data-phone="Call " href="tel:${TEL}">Call ${PHONE}</a> <a class="btn line" href="contact.html?unit=${u.id}">Open the contact page</a></p>
      ${form}</div>`}
    <p class="ulinks"><a href="inventory.html">All trucks for sale</a> · <a href="financing.html">Financing and payment</a> · <a href="delivery.html">Delivery and pickup</a></p>
  </div>
</div></div></section>
`;
  return frame({ path, pageTitle, desc, image: photos.length ? abs(photos[0]) : "", ld: [vehicle, crumbs] }) + body + frameEnd;
}
const keep = new Set(["manifest.json", "index.json"]);
for (const u of Object.values(state.units)) {
  const before = existsSync(u.path) ? readFileSync(u.path, "utf8") : "";
  const html = truckPage(u);
  if (html !== before) { writeFileSync(u.path, html); u.lastmod = today; console.log(before ? "updated" : "created", u.path); }
  keep.add(u.path.slice("trucks/".length));
}
for (const f of readdirSync("trucks")) if (f.endsWith(".html") && !keep.has(f)) { unlinkSync("trucks/" + f); console.log("removed", "trucks/" + f); }
// Which trucks have a page, for the browser script.
save("trucks/index.json", JSON.stringify(Object.fromEntries(Object.values(state.units).filter((u) => !u.sold).map((u) => [u.id, u.path]))) + "\n");

// ---------- the lists written into the pages ----------
const ICO = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = { miles: ICO('<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>'), engine: ICO('<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>'), trans: ICO('<circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><path d="M6 7.6v8.8M12 7.6v8.8M18 7.6V12H6"/>'), cab: ICO('<path d="M3 17V7h9v10M12 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="1.8"/><circle cx="16.5" cy="18" r="1.8"/>') };
const card = (u) => {
  const specs = [["miles", u.mileage != null ? miles(u.mileage) + " mi" : ""], ["engine", [u.engine, u.hp ? u.hp + " hp" : ""].filter(Boolean).join(", ")], ["trans", u.transmission], ["cab", u.config]].filter((x) => x[1]);
  return `<a class="tc" data-id="${u.id}" href="${u.path}">
    <div class="ph">${u.photos.length ? `<img class="ssr" src="${esc(small(u)[0])}" alt="${esc(title(u))}${u.stock_no ? " stock #" + esc(u.stock_no) : ""}" loading="lazy" decoding="async">` : "Photos coming soon"}${u.status !== "Available" ? `<span class="flag">${esc(u.status)}</span>` : ""}</div>
    <div class="bd">${u.stock_no ? `<div class="unit">Unit #${esc(u.stock_no)}</div>` : ""}<div class="ttl">${esc(title(u))}</div>
    <ul class="specs">${specs.map(([k, v]) => `<li>${ICON[k]}<span>${esc(v)}</span></li>`).join("")}</ul>
    <div class="price">${esc(priceText(u))}</div>
    <span class="btn go">${isSoon(u) ? "Tell me when it arrives" : "See this truck"}</span></div></a>`;
};
const lotRow = (u) => `<a class="lotrow" href="${u.path}">
    <span class="th">${u.photos.length ? `<img src="${esc(small(u)[0])}" alt="${esc(title(u))}" loading="lazy" decoding="async">` : ""}</span>
    <span class="tx"><b>${esc(title(u))}</b><span>${esc([u.stock_no ? "Unit #" + u.stock_no : "", u.mileage != null ? miles(u.mileage) + " mi" : "", u.status !== "Available" ? u.status : ""].filter(Boolean).join(" · "))}</span></span>
    <span class="pr">${esc(u.price != null ? money(u.price) : "Call for price")}</span></a>`;
const current = feed.units.map((u) => state.units[u.id]), sale = current.filter((u) => !isSoon(u)), soon = current.filter(isSoon);
const emptyInv = `<div class="empty"><h3>New trucks are on the way</h3><p>Our next used semi trucks are being prepared for sale in ${PLACE}. Call <a href="tel:${TEL}">${PHONE}</a> or use the contact form and we will tell you when a truck that fits arrives.</p><a class="btn" href="contact.html">Tell us what you need</a></div>`;
const emptyLot = `<div class="empty"><h3>New trucks are on the way</h3><p>Our next units are being prepared for sale. Call <a href="tel:${TEL}">${PHONE}</a> or tell us what you are looking for and we will contact you when a match arrives.</p><a class="btn" href="contact.html">Tell us what you need</a></div>`;
const itemList = sale.length ? `<script type="application/ld+json" data-built>${JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", itemListElement: sale.map((u, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE}/${u.path}`, name: title(u) })) }).replace(/</g, "\\u003c")}</script>\n` : "";

let inv = readFileSync("inventory.html", "utf8");
inv = between(inv, "INV", sale.length ? sale.map(card).join("") : emptyInv);
inv = between(inv, "SOON", soon.map(card).join(""));
inv = inv.replace(/<section id="soonSection"( hidden)?><!--SOONFLAG-->/, `<section id="soonSection"${soon.length ? "" : " hidden"}><!--SOONFLAG-->`);
inv = inv.replace(/<script type="application\/ld\+json" data-built>[\s\S]*?<\/script>\n/, "").replace("</head>", itemList + "</head>");
save("inventory.html", inv);
for (const f of ["index.html", "used-semi-trucks-indiana.html"]) if (existsSync(f)) save(f, between(readFileSync(f, "utf8"), "LOT", sale.length ? sale.slice(0, f === "index.html" ? 4 : 8).map(lotRow).join("") : emptyLot));

// ---------- sitemap ----------
// A page's date is the day its content last changed: from the site's history for the fixed pages, from the build for truck pages.
const gitDate = (f) => { try { return execSync(`git log -1 --format=%cs -- "${f}"`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } };
const changed = (f) => { try { return execSync(`git status --porcelain -- "${f}"`, { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() !== ""; } catch { return true; } };
const fixed = ["index.html", "inventory.html", "used-semi-trucks-indiana.html", "financing.html", "warranty.html", "delivery.html", "buying-guide.html", "faq.html", "about.html", "contact.html", "privacy.html"].filter((f) => existsSync(f));
const urls = [...fixed.map((f) => [f === "index.html" ? "" : f, changed(f) ? today : gitDate(f) || today]), ...Object.values(state.units).sort((a, b) => a.path.localeCompare(b.path)).map((u) => [u.path, u.lastmod])];
save("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([p, d]) => `  <url><loc>${SITE}/${p}</loc><lastmod>${d}</lastmod></url>`).join("\n")}\n</urlset>\n`);
save(stateFile, JSON.stringify(state, null, 1) + "\n");
console.log(`${sale.length} for sale, ${soon.length} coming soon, ${Object.values(state.units).filter((u) => u.sold).length} sold pages kept`);
