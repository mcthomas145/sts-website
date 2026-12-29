// Supreme Truck Sales website. Inventory and inquiries connect to the STS management system.
const WORKER_URL = "https://sts-dealer.matt-c78.workers.dev";

const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => "$" + Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 });
const title = (u) => [u.year, u.make, u.model].filter(Boolean).join(" ");
let UNITS = [], DEALER = {}, LOADED = false;
// Trucks that have their own page (built from the inventory): truck id -> page address. Others open in a window on the inventory page.
let PAGES = {};
const unitUrl = (u) => PAGES[u.id] || "inventory.html?unit=" + u.id;
const isSoon = (u) => u.status === "Coming Soon";
const forSale = () => UNITS.filter((u) => !isSoon(u)), comingSoon = () => UNITS.filter(isSoon);

// mobile menu
const menu = $(".menu"), nav = $(".nav");
// Once the orange line under the banner has scrolled up to the header, the header carries it for the rest of the page.
const topBar = $(".top"), oline = $(".oline");
if (topBar && oline) {
  let queued = false;
  const check = () => { queued = false; topBar.classList.toggle("lined", oline.getBoundingClientRect().top <= topBar.getBoundingClientRect().bottom); };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(check); } };
  addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask); check();
}
if (menu) menu.addEventListener("click", () => { const open = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", open); });

function fillDealer() {
  const tel = (DEALER.phone || "").replace(/[^\d+]/g, "");
  document.querySelectorAll("[data-phone]").forEach((el) => { if (!tel) return; el.hidden = false; el.href = "tel:" + tel; const t = $("[data-phone-text]", el) || el; t.textContent = (el.dataset.phone || "") + DEALER.phone; });
  // The public email is fixed on the site (info@), so a personal address saved in the management system never shows here.
  document.querySelectorAll("[data-email]").forEach((el) => { el.hidden = false; });
  // The street address saved in the management system is deliberately not shown on the public site (city only).
}

const chev = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const arrows = (u) => u.photos.length > 1 ? `<button type="button" class="pnav prev" data-nav="-1" aria-label="Previous photo">${chev(-1)}</button><button type="button" class="pnav next" data-nav="1" aria-label="Next photo">${chev(1)}</button>` : "";
// Photos sit side by side in a strip that slides. Only the first one loads up front;
// the ones either side of the photo on screen are fetched ahead of time so sliding never waits.
// Cards use the small copy of each photo (u.thumbs); the truck's own window uses the full-size one.
const small = (u) => (u.thumbs && u.thumbs.length === u.photos.length ? u.thumbs : u.photos);
const track = (u, list) => `<div class="trk">${list.map((p, i) => `<img ${i ? "data-src" : "src"}="${esc(p)}" alt="${i ? "" : esc(title(u))}" decoding="async" draggable="false">`).join("")}</div>`;
function warm(gal, i) {
  const im = gal.querySelectorAll(".trk img"), n = im.length;
  for (const k of [i, i + 1, i - 1]) { const el = im[((k % n) + n) % n]; if (el && el.dataset.src) { el.src = el.dataset.src; delete el.dataset.src; } }
}
function mark(gal, i) {
  gal.dataset.i = i; warm(gal, i);
  gal.querySelectorAll(".dots span").forEach((d, k) => d.classList.toggle("on", k === i));
  const th = gal.parentNode.querySelectorAll(".thumbs button");
  th.forEach((b, k) => b.classList.toggle("on", k === i));
  if (th[i]) { const box = th[i].parentNode; box.scrollLeft = th[i].offsetLeft - box.offsetLeft - (box.clientWidth - th[i].offsetWidth) / 2; }
}
function showPhoto(gal, i) {
  const t = $(".trk", gal); if (!t) return;
  const n = t.children.length, from = Number(gal.dataset.i) || 0; i = ((i % n) + n) % n;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  mark(gal, i);
  t.scrollTo({ left: i * t.clientWidth, behavior: still || Math.abs(i - from) > 1 ? "instant" : "smooth" });
}
// swiping or trackpad scrolling moves the strip directly; keep the dots and thumbnails in step
document.addEventListener("scroll", (e) => {
  const t = e.target; if (!t.classList || !t.classList.contains("trk") || !t.clientWidth) return;
  const g = t.closest("[data-gal]"), i = Math.round(t.scrollLeft / t.clientWidth);
  if (g && i !== Number(g.dataset.i)) mark(g, i);
}, true);
// fetch the neighbouring photos as soon as a card is on screen
// ...but only once its first photo has arrived, so the extras never slow down what the visitor sees first
const afterFirst = (g) => { const f = $(".trk img", g); if (!f) return; f.complete ? warm(g, 0) : f.addEventListener("load", () => warm(g, 0), { once: true }); };
const seen = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { afterFirst(x.target); seen.unobserve(x.target); } }), { rootMargin: "200px" }) : null;
const watch = (root) => root.querySelectorAll("[data-gal]").forEach((g) => (seen ? seen.observe(g) : afterFirst(g)));
const ico = (d) => `<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  miles: ico('<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>'),
  engine: ico('<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>'),
  trans: ico('<circle cx="6" cy="6" r="1.6"/><circle cx="12" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/><circle cx="6" cy="18" r="1.6"/><circle cx="12" cy="18" r="1.6"/><path d="M6 7.6v8.8M12 7.6v8.8M18 7.6V12H6"/>'),
  cab: ico('<path d="M3 17V7h9v10M12 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="1.8"/><circle cx="16.5" cy="18" r="1.8"/>'),
};
function card(u) {
  const specs = [["miles", u.mileage != null ? Number(u.mileage).toLocaleString() + " mi" : ""], ["engine", [u.engine, u.hp ? u.hp + " hp" : ""].filter(Boolean).join(", ")], ["trans", u.transmission], ["cab", u.config]].filter((x) => x[1]);
  const n = u.photos.length;
  const page = PAGES[u.id], open = page ? `<a class="tc" data-id="${u.id}" href="${esc(page)}">` : `<div class="tc" data-id="${u.id}" role="link" tabindex="0">`;
  return `${open}
    <div class="ph" data-gal="${u.id}" data-i="0">${n ? `${track(u, small(u))}${arrows(u)}${n > 1 ? `<div class="dots">${u.photos.map((p, i) => `<span${i ? "" : ' class="on"'}></span>`).join("")}</div>` : ""}` : "Photos coming soon"}${u.status !== "Available" ? `<span class="flag">${esc(u.status)}</span>` : ""}</div>
    <div class="bd">${u.stock_no ? `<div class="unit">Unit #${esc(u.stock_no)}</div>` : ""}<div class="ttl">${esc(title(u))}</div>
    <ul class="specs">${specs.map(([k, v]) => `<li>${ICON[k]}<span>${esc(v)}</span></li>`).join("")}</ul>
    <div class="price">${u.price != null ? money(u.price) : isSoon(u) ? "Price to be announced" : "Call for price"}</div>
    <span class="btn go">${isSoon(u) ? "Tell me when it arrives" : page ? "See this truck" : "Ask about this truck"}</span></div>${page ? "</a>" : "</div>"}`;
}
const emptyMsg = `<div class="empty"><h3>New trucks are on the way</h3><p>Our next used semi trucks are being prepared for sale in Anderson, Indiana. Call <a href="tel:+17656153322">765.615.3322</a> or use the contact form and we will tell you when a truck that fits arrives.</p><a class="btn" href="contact.html">Tell us what you need</a></div>`;

function drawInventory() {
  const grid = $("#grid"); if (!grid) return;
  const q = $("#q").value.trim().toLowerCase(), make = $("#make").value, sort = $("#sort").value;
  let list = UNITS.filter((u) => (!make || u.make === make) && (!q || [u.stock_no, u.year, u.make, u.model, u.engine, u.transmission, u.config, u.type].join(" ").toLowerCase().includes(q)));
  const big = Number.MAX_SAFE_INTEGER;
  const by = { plow: (a, b) => (a.price ?? big) - (b.price ?? big), phigh: (a, b) => (b.price ?? -1) - (a.price ?? -1), miles: (a, b) => (a.mileage ?? big) - (b.mileage ?? big), year: (a, b) => (b.year ?? 0) - (a.year ?? 0) }[sort];
  if (by) list = [...list].sort(by);
  const sale = list.filter((u) => !isSoon(u)), soon = list.filter(isSoon), any = forSale().length;
  $("#count").textContent = any ? `${sale.length} truck${sale.length === 1 ? "" : "s"} listed` : "";
  grid.innerHTML = any ? (sale.length ? sale.map(card).join("") : `<p>No trucks match that search. <a href="inventory.html">Show all trucks</a></p>`) : emptyMsg;
  drawSoon(soon);
}
function drawSoon(list) {
  const sec = $("#soonSection"); if (!sec) return;
  sec.hidden = !list.length; $("#soon").innerHTML = list.map(card).join(""); watch(document);
  if (list.length && location.hash === "#soonSection" && !sec.dataset.jumped) { sec.dataset.jumped = 1; sec.scrollIntoView(); }
}
// Home page: a short list of trucks that links into the inventory.
function drawFeatured() {
  const el = $("#lot"); if (!el) return;
  const sale = forSale(), soon = comingSoon().length;
  const row = (u) => `<a class="lotrow" href="${esc(unitUrl(u))}">
    <span class="th">${u.photos.length ? `<img src="${esc(small(u)[0])}" alt="${esc(title(u))}" loading="lazy" decoding="async">` : ""}</span>
    <span class="tx"><b>${esc(title(u))}</b><span>${esc([u.stock_no ? "Unit #" + u.stock_no : "", u.mileage != null ? Number(u.mileage).toLocaleString() + " mi" : "", u.status !== "Available" ? u.status : ""].filter(Boolean).join(" \u00b7 "))}</span></span>
    <span class="pr">${u.price != null ? money(u.price) : "Call for price"}</span></a>`;
  el.innerHTML = sale.length ? sale.slice(0, 4).map(row).join("") : emptyMsg;
  const sl = $("#soonLine");
  if (soon) { sl.hidden = false; sl.innerHTML = `<a href="inventory.html#soonSection">${soon === 1 ? "One more truck is" : soon + " more trucks are"} arriving soon</a>`; }
}
function vehicleSchema() {
  const sale = forSale(); // trucks that are not for sale yet are left out of what Google reads as offers
  if (!sale.length || !$("#grid") || $("script[data-built]")) return; // the page already carries the list when it was built with trucks
  const s = document.createElement("script"); s.type = "application/ld+json";
  s.textContent = JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", itemListElement: sale.map((u, i) => ({ "@type": "ListItem", position: i + 1, item: {
    "@type": "Vehicle", name: title(u), url: "https://ststrucksales.com/" + unitUrl(u), image: u.photos.slice(0, 5), sku: u.stock_no || undefined,
    vehicleModelDate: u.year || undefined, brand: u.make ? { "@type": "Brand", name: u.make } : undefined, model: u.model || undefined, color: u.color || undefined,
    mileageFromOdometer: u.mileage != null ? { "@type": "QuantitativeValue", value: u.mileage, unitCode: "SMI" } : undefined, vehicleTransmission: u.transmission || undefined,
    itemCondition: "https://schema.org/UsedCondition", description: u.description || undefined,
    offers: u.price != null ? { "@type": "Offer", price: u.price, priceCurrency: "USD", availability: "https://schema.org/InStock", seller: { "@type": "AutoDealer", name: "Supreme Truck Sales" } } : undefined } })) });
  document.head.appendChild(s);
}

// Fills every "which trucks" checklist from live inventory. `checked` is the truck already being viewed, if any.
function fillPicks(root = document, checked = 0) {
  root.querySelectorAll("[data-pick]").forEach((box) => {
    if (!UNITS.length) return;
    $(".picklist", box).innerHTML = UNITS.map((u) => `<label><input type="checkbox" name="unit" value="${u.id}" ${u.id === checked ? "checked" : ""}> <span>${u.stock_no ? "Unit " + esc(u.stock_no) + ": " : ""}${esc(title(u))}${u.price != null ? " · " + money(u.price) : ""}${u.status !== "Available" ? " (" + esc(u.status) + ")" : ""}</span></label>`).join("");
    box.hidden = false;
  });
}
function leadForm(unitId) {
  return `<form data-lead ${unitId ? `data-unit="${unitId}"` : ""}>
    <div class="two"><label>First name <span class="req" aria-hidden="true">*</span><input name="first_name" required autocomplete="given-name"></label><label>Last name <span class="req" aria-hidden="true">*</span><input name="last_name" required autocomplete="family-name"></label></div>
    <label>Phone <span class="req" aria-hidden="true">*</span><input name="phone" required inputmode="tel" autocomplete="tel"></label>
    <label>Email <span class="req" aria-hidden="true">*</span><input name="email" type="email" required autocomplete="email"></label>
    <fieldset class="pick" data-pick hidden><legend>${unitId ? "Interested in other trucks too? Tick them" : "Which trucks are you interested in? (optional)"}</legend><div class="picklist"></div></fieldset>
    <label>Message (optional)<textarea name="message" rows="3"></textarea></label>
    <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
    <p class="reqnote"><span class="req" aria-hidden="true">*</span> Required</p><div class="msg" role="status"></div><button class="btn">Send inquiry</button>
    <p class="consent">By sending this form you agree that we may contact you by phone, text or email about your inquiry. See our <a href="privacy.html">privacy policy</a>.</p></form>`;
}
function openUnit(id) {
  const u = UNITS.find((x) => x.id === id); if (!u) return;
  const specs = [["Unit", u.stock_no], ["VIN", u.vin], ["Mileage", u.mileage != null ? Number(u.mileage).toLocaleString() : ""], ["Cab", u.config], ["Engine", u.engine], ["Horsepower", u.hp], ["Transmission", u.transmission], ["Axles", u.axle], ["Rear ratio", u.ratio], ["Suspension", u.suspension], ["Wheelbase", u.wheelbase], ["Tires and wheels", u.tires], ["Color", u.color]].filter((s) => s[1] != null && s[1] !== "");
  $("#modal").innerHTML = `<div class="overlay" data-close><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title(u))}">
    <div class="mh"><h2>${esc(title(u))}</h2><button class="btn line" data-close>Close</button></div>
    <div class="cols"><div>
      ${u.photos.length ? `<div class="gal" data-gal="${u.id}" data-i="0">${track(u, u.photos)}${arrows(u)}</div>${u.photos.length > 1 ? `<div class="thumbs">${small(u).map((p, i) => `<button class="${i ? "" : "on"}" data-photo="${i}" aria-label="Photo ${i + 1}"><img src="${esc(p)}" alt="" loading="lazy"></button>`).join("")}</div>` : ""}` : `<div class="big tc"><div class="ph" style="height:100%">Photos coming soon</div></div>`}
      ${u.description ? `<h3>About this truck</h3><p class="pre">${esc(u.description)}</p>` : ""}
      ${u.features.length ? `<h3>Features</h3><ul>${u.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
      ${u.warranty ? `<h3>Warranty</h3><p class="pre">${esc(u.warranty)}</p>` : ""}
    </div><div>
      <div class="price" style="font-size:2.4rem">${u.price != null ? money(u.price) : isSoon(u) ? "Price to be announced" : "Call for price"}</div>${isSoon(u) ? `<p><b>Coming soon.</b> This truck is not for sale yet. Send the form and we will contact you when it is ready.</p>` : u.status !== "Available" ? `<p><b>${esc(u.status)}</b></p>` : ""}
      <dl class="spec">${specs.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      <h3>Ask about this truck</h3>${leadForm(u.id)}
    </div></div></div></div>`;
  document.title = `${title(u)} for sale | Supreme Truck Sales`;
  fillPicks($("#modal"), u.id);
  const mg = $("#modal [data-gal]"); if (mg) warm(mg, 0);
  history.replaceState(null, "", "inventory.html?unit=" + u.id);
}
function closeUnit() { if (!$("#modal") || !$("#modal").innerHTML) return; $("#modal").innerHTML = ""; if (location.search.includes("unit=")) history.replaceState(null, "", location.pathname); document.title = document.body.dataset.title || document.title; }

document.addEventListener("click", (e) => {
  const nv = e.target.closest("[data-nav]");
  if (nv) { e.preventDefault(); const g = nv.closest("[data-gal]"); showPhoto(g, Number(g.dataset.i) + Number(nv.dataset.nav)); return; }
  const c = e.target.closest(".tc[data-id]");
  if (c) { if (c.tagName === "A") return; if ($("#grid")) return openUnit(Number(c.dataset.id)); location.href = "inventory.html?unit=" + c.dataset.id; return; } // a card that is a link just follows it
  const th = e.target.closest("[data-photo]");
  if (th) { const w = th.closest(".gwrap"); showPhoto(w ? $("[data-gal]", w) : $("#modal [data-gal]"), Number(th.dataset.photo)); return; }
  if (e.target.matches("[data-close]")) closeUnit();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") return closeUnit();
  const g = $("#modal [data-gal]") || $(".unitpage [data-gal]");
  if (g && !e.target.closest("input,textarea,select") && (e.key === "ArrowLeft" || e.key === "ArrowRight")) { showPhoto(g, Number(g.dataset.i) + (e.key === "ArrowLeft" ? -1 : 1)); return; }
  if (e.key === "Enter" && e.target.matches(".tc[data-id]")) e.target.click();
});
document.addEventListener("submit", async (e) => {
  const f = e.target;
  if (f.matches("[data-find]")) { e.preventDefault(); const p = new URLSearchParams(new FormData(f)); for (const [k, v] of [...p]) if (!v) p.delete(k); location.href = "inventory.html" + (p.toString() ? "?" + p : ""); return; }
  if (!f.matches("[data-lead]")) return;
  e.preventDefault();
  const fd = new FormData(f), msg = $(".msg", f), btn = $("button", f), body = Object.fromEntries(fd);
  delete body.unit;
  if (!String(body.first_name || "").trim() || !String(body.last_name || "").trim()) { msg.textContent = "Enter your first and last name."; return; }
  body.name = (body.first_name.trim() + " " + body.last_name.trim()).trim(); // the lead keeps one full name
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(body.email || "").trim())) { msg.textContent = "Enter a valid email address."; return; }
  body.unit_ids = [...new Set([f.dataset.unit, ...fd.getAll("unit")].filter(Boolean).map(Number))];
  if (body.unit_ids.length) body.unit_id = body.unit_ids[0];
  if (f.dataset.topic) body.message = `[${f.dataset.topic}] ${body.message || ""}`.trim();
  btn.disabled = true; msg.textContent = "Sending…";
  try {
    const r = await fetch(WORKER_URL + "/api/public/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Your message did not send. Please try again or call us.");
    f.innerHTML = `<h3>Message sent</h3><p>We have your inquiry and will contact you shortly.</p>`;
  } catch (err) { msg.textContent = err.message; btn.disabled = false; }
});
["input", "change"].forEach((ev) => document.addEventListener(ev, (e) => { if (["q", "make", "sort"].includes(e.target.id)) drawInventory(); }));

(async () => {
  document.body.dataset.title = document.title;
  try {
    const [d, pages] = await Promise.all([fetch(WORKER_URL + "/api/public/inventory").then((r) => r.json()), fetch("trucks/index.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({}))]);
    UNITS = d.units || []; DEALER = d.dealer || {}; PAGES = pages || {}; LOADED = true;
  } catch { const c = $("#count"); if (c && !$("#grid .tc")) c.textContent = "Inventory is temporarily unavailable. Please contact us."; }
  fillDealer();
  if (!LOADED) return; // the page keeps the trucks it was built with
  const p = new URLSearchParams(location.search), asked = Number(p.get("unit"));
  if ($("#grid") && asked && PAGES[asked]) { location.replace(PAGES[asked]); return; } // old links to a truck go to its own page
  drawFeatured(); fillPicks(document, $("#grid") ? 0 : asked);
  if ($("#grid")) {
    const makes = [...new Set(UNITS.map((u) => u.make).filter(Boolean))].sort();
    $("#make").insertAdjacentHTML("beforeend", makes.map((m) => `<option>${esc(m)}</option>`).join(""));
    if (p.get("q")) $("#q").value = p.get("q");
    if (p.get("make") && makes.includes(p.get("make"))) $("#make").value = p.get("make");
    drawInventory(); vehicleSchema();
    if (asked) openUnit(asked);
  }
  // A truck's own page was built earlier; bring its price and status up to the minute.
  const up = $("[data-unit-page]");
  if (up && !up.hasAttribute("data-sold")) {
    const u = UNITS.find((x) => x.id === Number(up.dataset.unitPage));
    if (!u) { const g = $("[data-gone]"); if (g) g.hidden = false; const f = $("form[data-lead]", up); if (f) f.hidden = true; }
    else { const pr = $("[data-live-price]"); if (pr) pr.textContent = u.price != null ? money(u.price) : isSoon(u) ? "Price to be announced" : "Call for price"; const st = $("[data-live-status]"); if (st && !isSoon(u)) st.innerHTML = u.status === "Available" ? "Available" : `<b>${esc(u.status)}</b>`; const g = $(".unitpage [data-gal]"); if (g) warm(g, 0); }
  }
  const fm = $("#findMake"); if (fm) fm.insertAdjacentHTML("beforeend", [...new Set(UNITS.map((u) => u.make).filter(Boolean))].sort().map((m) => `<option>${esc(m)}</option>`).join(""));
})();

// Phone fields tidy themselves to (xxx) xxx - xxxx as the visitor types.
function fmtPhone(v) {
  let d = String(v).replace(/\D/g, ""); if (d.length > 10 && d[0] === "1") d = d.slice(1); d = d.slice(0, 10);
  if (!d) return "";
  if (d.length < 4) return "(" + d;
  if (d.length < 7) return "(" + d.slice(0, 3) + ") " + d.slice(3);
  return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + " - " + d.slice(6);
}
document.addEventListener("input", (e) => {
  const t = e.target; if (!t.matches || !t.matches('input[name="phone"]')) return;
  const atEnd = t.selectionStart === t.value.length, next = fmtPhone(t.value);
  if (next === t.value) return;
  const digitsBefore = t.value.slice(0, t.selectionStart).replace(/\D/g, "").length;
  t.value = next;
  if (atEnd) return;
  let pos = 0, seen = 0; while (pos < next.length && seen < digitsBefore) { if (/\d/.test(next[pos])) seen++; pos++; }
  try { t.setSelectionRange(pos, pos); } catch {}
});

// ---------- chat ----------
// During chat hours the visitor talks to a salesperson live. Outside them the same button opens the contact form.
(() => {
  const KEY = "stsChat";
  const store = { get() { try { return sessionStorage.getItem(KEY); } catch { return null; } }, set(v) { try { v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY); } catch {} } };
  let id = store.get(), last = 0, state = "", timer = null, unread = 0, lastStatus = "", polling = false;
  const shown = new Set(); // message ids already on screen, so one message can never be drawn twice
  const btn = document.createElement("button"); btn.type = "button"; btn.className = "chatbtn"; btn.id = "chatBtn"; btn.setAttribute("aria-expanded", "false"); btn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.6 4.1a.6.6 0 0 1-1-.45V16A2.5 2.5 0 0 1 4 13.5z" fill="currentColor"/></svg><span>Chat</span><i hidden></i>';
  const box = document.createElement("section"); box.className = "chatbox"; box.id = "chatBox"; box.hidden = true; box.setAttribute("aria-label", "Chat with Supreme Truck Sales");
  box.innerHTML = '<header><b>Chat with us</b><button type="button" data-chat="hide" aria-label="Close chat window">\u00d7</button></header><div class="cb"></div>';
  document.body.append(btn, box);
  const body = () => $(".cb", box);
  const unitNow = () => Number(new URLSearchParams(location.search).get("unit")) || null;
  const call = async (path, opt) => { const r = await fetch(WORKER_URL + "/api/public/chat" + path, opt && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(opt) }); const d = await r.json().catch(() => ({})); return { ok: r.ok, status: r.status, d }; };
  const setUnread = (n) => { unread = n; $("i", btn).hidden = !n; };

  function showOffline(hours) {
    state = "offline";
    body().innerHTML = `<p class="cnote">Live chat is closed right now${hours ? ". Chat hours: " + esc(hours) : ""}. Send us a message and we will get back to you.</p>${leadForm(unitNow())}`;
    fillPicks(box, unitNow());
  }
  function showStart() {
    state = "start";
    body().innerHTML = `<form data-chat-start>
      <div class="two"><label>First name <span class="req" aria-hidden="true">*</span><input name="first_name" required autocomplete="given-name"></label><label>Last name <span class="req" aria-hidden="true">*</span><input name="last_name" required autocomplete="family-name"></label></div>
      <label>Email <span class="req" aria-hidden="true">*</span><input name="email" type="email" required autocomplete="email"></label>
      <label>Phone <span class="req" aria-hidden="true">*</span><input name="phone" required inputmode="tel" autocomplete="tel"></label>
      <label>What can we help with? <span class="req" aria-hidden="true">*</span><textarea name="message" rows="2" required maxlength="1000"></textarea></label>
      <div class="hp" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="reqnote"><span class="req" aria-hidden="true">*</span> Required</p><div class="msg" role="status"></div><button class="btn">Start chat</button>
      <p class="consent">We ask for your details so we can follow up if the chat drops. We keep a record of the chat. See our <a href="privacy.html">privacy policy</a>.</p></form>`;
    const f = $("input", body()); if (f) f.focus();
  }
  function showChat() {
    state = "chat"; last = 0; shown.clear();
    body().innerHTML = `<div class="clog" aria-live="polite"></div><p class="cstat" role="status"></p>
      <form data-chat-send><input name="body" maxlength="1000" autocomplete="off" placeholder="Type a message" aria-label="Message"><button class="btn">Send</button></form>
      <p class="cend"><button type="button" data-chat="end">End chat</button></p>`;
  }
  function add(m) {
    const log = $(".clog", box); if (!log) return;
    const el = document.createElement("div"); el.className = "cm " + m.sender;
    el.textContent = m.body;
    if (m.sender === "staff" && m.who) { const w = document.createElement("span"); w.textContent = m.who; el.prepend(w); }
    log.append(el); log.scrollTop = log.scrollHeight;
  }
  function setStatus(d) {
    const st = $(".cstat", box), form = $("[data-chat-send]", box), end = $(".cend", box); if (!st) return;
    const live = d.status === "waiting" || d.status === "active";
    st.textContent = d.status === "waiting" ? "Connecting you with someone on our team\u2026" : d.status === "active" ? "You are chatting with " + (d.with || "our team") + "." : "";
    if (form) form.hidden = !live; if (end) end.hidden = !live;
    if (!live && lastStatus !== d.status && !$(".cnew", box)) { const p = document.createElement("p"); p.className = "cnew"; p.innerHTML = '<button type="button" class="btn line" data-chat="new">Start a new chat</button>'; body().append(p); }
    lastStatus = d.status;
  }
  async function poll() {
    if (!id || polling) return; // never run two checks at once
    polling = true;
    try {
      const r = await call("/" + id + "?after=" + last);
      if (r.status === 404) { id = null; store.set(null); stop(); if (!box.hidden) open(); return; }
      if (!r.ok) return;
      if (state !== "chat") showChat();
      for (const m of r.d.messages) { if (shown.has(m.id)) continue; shown.add(m.id); add(m); last = Math.max(last, m.id); if (box.hidden && m.sender !== "visitor") setUnread(unread + 1); }
      setStatus(r.d);
      if (r.d.status !== "waiting" && r.d.status !== "active") { stop(); store.set(null); id = null; }
    } catch {} finally { polling = false; }
  }
  function start() { stop(); const tick = async () => { await poll(); if (id) timer = setTimeout(tick, document.hidden ? 6000 : 2500); }; tick(); }
  function stop() { clearTimeout(timer); timer = null; }
  async function open() {
    box.hidden = false; btn.setAttribute("aria-expanded", "true"); setUnread(0);
    if (id) { if (state !== "chat") { showChat(); start(); } const i = $("[data-chat-send] input", box); if (i) i.focus(); return; }
    if (state === "chat" || state === "start" || state === "offline") return; // keep what is already showing
    body().innerHTML = '<p class="cnote">One moment\u2026</p>';
    try { const r = await call("/status"); r.ok && r.d.open ? showStart() : showOffline(r.d.hours); } catch { showOffline(""); }
  }
  btn.addEventListener("click", () => { if (box.hidden) open(); else { box.hidden = true; btn.setAttribute("aria-expanded", "false"); } });
  box.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-chat]"); if (!a) return;
    if (a.dataset.chat === "hide") { box.hidden = true; btn.setAttribute("aria-expanded", "false"); btn.focus(); }
    if (a.dataset.chat === "end" && id) { a.disabled = true; try { await call("/" + id + "/end", {}); } catch {} await poll(); }
    if (a.dataset.chat === "new") { state = ""; lastStatus = ""; open(); }
  });
  box.addEventListener("submit", async (e) => {
    const f = e.target;
    if (f.matches("[data-chat-start]")) {
      e.preventDefault();
      const msg = $(".msg", f), b = $("button", f), data = Object.fromEntries(new FormData(f));
      data.unit_id = unitNow(); data.page = location.pathname.split("/").pop() || "home";
      b.disabled = true; msg.textContent = "Starting\u2026";
      try {
        const r = await call("", data);
        if (r.status === 409 && r.d.closed) return showOffline(r.d.hours);
        if (!r.ok || !r.d.id) throw new Error(r.d.error || "The chat did not start. Please try again or call us.");
        id = r.d.id; store.set(id); lastStatus = ""; showChat(); start();
      } catch (err) { msg.textContent = err.message; b.disabled = false; }
    }
    if (f.matches("[data-chat-send]")) {
      e.preventDefault();
      const i = $("input", f), text = i.value.trim(); if (!text || !id) return;
      i.value = "";
      try { const r = await call("/" + id + "/msg", { body: text }); if (!r.ok) { i.value = text; $(".cstat", box).textContent = r.d.error || "That did not send. Try again."; } else { stop(); start(); } } catch { i.value = text; }
      i.focus();
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !box.hidden && box.contains(document.activeElement)) { box.hidden = true; btn.setAttribute("aria-expanded", "false"); btn.focus(); } });
  if (id) { showChat(); start(); } // a chat was already under way on another page
})();
