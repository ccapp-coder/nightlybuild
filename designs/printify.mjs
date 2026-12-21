// Put the designs into Printify. Plans by default and changes nothing; add --go to write.
//
//   node designs/printify.mjs create  [slug ...] [--go]   new designs as DRAFT products
//   node designs/printify.mjs refresh [slug ...] [--go]   new art on the 24 kept originals
//   node designs/printify.mjs retire            [--go]   tag the other 48 originals "draft"
//   node designs/printify.mjs refit   [slug ...] [--go]   re-apply the art to the new designs' existing products
//   (refresh and refit take --cups to touch only the mugs and tumblers)
//
// Run `node designs/render.mjs` first (it writes designs/out/). Needs PRINTIFY_API_TOKEN
// in the environment (in a Claude cloud session the proxy adds the real key; any
// placeholder value works there).
//
// ORDER MATTERS. The store hides products tagged "draft" only once this branch is deployed.
// Before that, a "draft" product shows in the shop at the next catalog refresh. So:
// deploy first, then create, check the drafts in Printify, then remove the tag to launch.
//
// Every new product copies an existing one of the same type (blueprint, print provider,
// colours, sizes, prices, the hoodie's neck label, and which colours get the dark-ink or
// light-ink file), so new products match the store's current blanks exactly.
import { readFileSync, existsSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const API = "https://api.printify.com/v1";
const SHOP = process.env.PRINTIFY_SHOP_ID || "28049090";
const TOKEN = process.env.PRINTIFY_API_TOKEN;
const here = fileURLToPath(new URL(".", import.meta.url));
const OUT = here + "out/";

const [cmd = "help", ...rest] = process.argv.slice(2);
const GO = rest.includes("--go");
const CUPS = rest.includes("--cups"); // refresh/refit: mugs and tumblers only
const only = rest.filter((a) => !a.startsWith("--"));

// The originals to retire (designs/README.md has the reasons). Titles before " - Nightly Build".
export const RETIRE = [
  "BUILD IN PUBLIC", "THE STANDUP IS ME TALKING TO MYSELF", "RUNWAY ANXIETY PREMIUM EDITION",
  "RUNWAY: TECHNICALLY STILL A RUNWAY", "SHIPPING WHILE YOU'RE SLEEPING", "SHIP FIRST PRETTY LATER",
  "DONE IS A FEATURE", "PUSHED TO PROD ON A FRIDAY, LIVING ON THE EDGE", "SHIP NOW, SLEEP IN Q4",
  "DEPLOYED PAST MIDNIGHT", "MIDNIGHT MEETINGS", "FUELED BY NIGHT", "WHILE THE CITY SLEEPS",
  "THE DREAM RUNS NIGHTLY", "COMPILING SOMETHING GREAT", "GAINS COMPILE OVERNIGHT",
  "STARS ALIGNED, TESTS GREEN", "EVERY BUG IS AN UNDOCUMENTED FEATURE OF THE NIGHT",
  "SLEEP IS A ROADMAP ITEM", "BOOTSTRAPPED & CAFFEINATED", "CASH FLOW IS MY LOVE LANGUAGE",
  "REVENUE IS A PERSONALITY TRAIT", "PROFITABLE EVENTUALLY", "PRE-REVENUE POST-DOUBT",
  "PRODUCT-MARKET FIT IS OUT THERE SOMEWHERE", "CUSTOMER NUMBER ONE IS ME", "FOUNDER MODE: ON",
  "EVERY HAT, ONE HEAD", "WEARING THE COMPANY", "SOLO, NOT ALONE", "BETTING ON MYSELF",
  "COMMIT TO THE DREAM", "IT'S ON", "PEACEFULLY GRINDING", "STILL STANDING, STILL BUILDING",
  "STARTED FROM A BLANK FILE", "MY BOSS IS MY BACKLOG", "I AUTOMATED MY JOB TO UNLOCK MORE JOBS",
  "MY FIVE-YEAR PLAN IS TONIGHT'S TO-DO LIST", "THE ONLY ON-TIME MEETING WAS WITH MYSELF",
  "QUIT THE JOB KEPT THE HOURS", "LATE SHIFT ON MYSELF", "ONE PERCENT, NIGHTLY",
  "COMPOUNDING QUIETLY", "POURING INTO MY OWN CUP", "RECEIPTS, NOT RESOLUTIONS",
  "SLOW LANE, RIGHT DIRECTION", "PAGES BEFORE PILLOWS",
];

const TYPES = [
  { kind: "T-Shirt", suffix: "Nightly Build T-Shirt", apparel: true },
  { kind: "Hoodie", suffix: "Nightly Build Hoodie", apparel: true, hoodie: true },
  { kind: "Mug", suffix: "Nightly Build Ceramic Mug 11oz", apparel: false },
  { kind: "Tumbler", suffix: "Nightly Build Insulated Tumbler", apparel: false },
];
// The template mug's wrap scale. Fixed here, since a refreshed mug starts from its own
// print area, whose scale this script may already have changed.
const MUG_TEMPLATE_SCALE = 0.9212;
// The product each type copies its blank from.
const TEMPLATE_DESIGN = "rm -rf doubts";

async function api(path, init = {}) {
  if (!TOKEN) throw new Error("PRINTIFY_API_TOKEN is not set");
  const res = await fetch(API + path, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json", "User-Agent": "nightlybuild-designs/1.0", ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${init.method || "GET"} ${path} -> ${res.status}: ${text.slice(0, 400)}`);
  return text ? JSON.parse(text) : null;
}

async function allProducts() {
  const out = [];
  for (let page = 1; ; page++) {
    const r = await api(`/shops/${SHOP}/products.json?limit=50&page=${page}`);
    out.push(...r.data);
    // Never trust last_page: Printify's count lags behind new products (see src/printify.ts).
    if (r.data.length < 50 || page >= 100) return out;
  }
}

const nameOf = (p) => p.title.split(" - Nightly Build")[0].trim();

const uploads = new Map();
async function upload(file) {
  if (uploads.has(file)) return uploads.get(file);
  const path = OUT + file;
  if (!existsSync(path)) throw new Error(`missing ${path}: run node designs/render.mjs first`);
  let id = `(upload ${file})`;
  if (GO) id = (await api("/uploads/images.json", { method: "POST", body: JSON.stringify({ file_name: file, contents: readFileSync(path).toString("base64") }) })).id;
  uploads.set(file, id);
  return id;
}


// ---- mug and tumbler fit ----
// The store shows one photo of a mug or tumbler: its front. Printify wraps the file around
// the cup, so anything wider than the front face runs round the sides and reads cut off
// (checked on Printify's own mockups, 2026-12-17). Each design is scaled from its real inked
// width so the whole of it sits on the front.
export const MUG_FACE = 0.31; // widest the ink may be, as a share of the mug file at the template's scale
export const TUMBLER_FACE = 0.32; // share of the tumbler's wrap the ink may cover
export const TUMBLER_MAX_SCALE = 0.62; // so the small marks grow a little, not into a billboard

/** Left and right of the inked (non-transparent) pixels of an 8-bit RGBA PNG, as shares of its width. */
export function inkSpan(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8, w = 0, h = 0, idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off), type = buf.toString("ascii", off + 4, off + 8), data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) throw new Error("inkSpan reads 8-bit RGBA, non-interlaced PNGs only");
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), bpp = 4, stride = w * bpp;
  let prev = Buffer.alloc(stride), cur = Buffer.alloc(stride), x0 = w, x1 = -1;
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) if (cur[x * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
    [prev, cur] = [cur, prev];
  }
  return x1 < 0 ? { left: 0.5, right: 0.5 } : { left: x0 / w, right: (x1 + 1) / w };
}

/** The scale a mug or tumbler file goes in at. */
export function cupScale(kind, templateScale, span) {
  const width = Math.max(span.right - span.left, 0.01);
  if (kind === "Mug") return +Math.min(templateScale, (templateScale * MUG_FACE) / width).toFixed(4);
  return +Math.min(TUMBLER_MAX_SCALE, TUMBLER_FACE / width).toFixed(4);
}

/** Which file a print area of the template gets: same side, same ink as the template used. */
function inkOf(placeholder) {
  const name = placeholder.images?.[0]?.name || "";
  return /ondark/.test(name) ? "ondark" : "onlight";
}

async function printAreas(template, type, d) {
  const areas = [];
  for (const pa of template.print_areas) {
    const placeholders = [];
    for (const ph of pa.placeholders) {
      if (ph.position === "front") {
        const ink = inkOf(ph);
        let file;
        if (!type.apparel) file = `${d.slug}_mug_${ink}.png`;
        else if (type.hoodie) file = d.placement === "leftchest" ? `${d.slug}_hoodiefront_${ink}.png` : `prompt_hoodiefront_${ink}.png`;
        else file = `${d.slug}_front_${ink}.png`;
        const t = ph.images[0];
        // Apparel art is laid out on the full canvas, so it goes in at scale 1. Mugs and
        // tumblers are fitted to the cup's front (cupScale), from the template's mug scale.
        let scale = 1, x = 0.5;
        if (!type.apparel) {
          const span = inkSpan(readFileSync(OUT + file));
          scale = cupScale(type.kind, type.kind === "Mug" ? MUG_TEMPLATE_SCALE : t.scale, span);
          // Centre the ink, not the file (BUGGING OUT's bug sits off to one side).
          x = +(0.5 - ((span.left + span.right) / 2 - 0.5) * scale).toFixed(4);
        }
        placeholders.push({ position: "front", images: [{ id: await upload(file), x, y: 0.5, scale, angle: 0 }] });
      } else if (ph.position === "back" && type.hoodie && d.back) {
        const ink = inkOf(pa.placeholders.find((x) => x.position === "front"));
        placeholders.push({ position: "back", images: [{ id: await upload(`${d.slug}_back_${ink}.png`), x: 0.5, y: 0.5, scale: 1, angle: 0 }] });
      } else if (ph.position !== "back") {
        // Anything else the template prints carries over as is, but only real uploaded images:
        // the hoodies' neck slot holds an empty Printify text layer (no src), which the API
        // refuses to copy ("Provided images do not exist"), so it is left out.
        const real = (ph.images ?? []).filter((im) => im.src);
        if (real.length) placeholders.push({ position: ph.position, images: real.map(({ id, x, y, scale, angle }) => ({ id, x, y, scale, angle })) });
      }
    }
    areas.push({ variant_ids: pa.variant_ids, placeholders });
  }
  return areas;
}

function description(title) {
  // A title with its own quotes is not wrapped again (no doubled quotes). 2026-12-21.
  const opener = title.includes('"') ? title : `"${title}"`;
  return `${opener}\n\nPart of Nightly Build, the line for people who build after the day job. Clean monospace, dark-mode-first, made for builders who would rather build than brag.\n\nPrinted on demand, built to last, and shipped while you sleep.`;
}

async function main() {
  if (!["create", "refresh", "retire", "refit"].includes(cmd)) {
    console.log("usage: node designs/printify.mjs create|refresh|retire|refit [slug ...] [--go]");
    return;
  }
  const designs = JSON.parse(readFileSync(OUT + "designs.json", "utf8"));
  const products = await allProducts();
  const byTitle = new Map(products.map((p) => [p.title, p]));
  const templates = new Map(TYPES.map((t) => [t.kind, byTitle.get(`${TEMPLATE_DESIGN} - ${t.suffix}`)]));
  for (const [k, t] of templates) if (!t) throw new Error(`template "${TEMPLATE_DESIGN} - ${k}" not found`);
  console.log(GO ? "WRITING to Printify" : "PLAN ONLY (add --go to write)");

  if (cmd === "retire") {
    const hits = products.filter((p) => RETIRE.includes(nameOf(p)));
    console.log(`${hits.length} products for ${RETIRE.length} designs get the "draft" tag (hidden from the store, not deleted)`);
    for (const p of hits) {
      if (p.tags.some((t) => t.toLowerCase() === "draft")) continue;
      console.log("  retire", p.title);
      if (GO) await api(`/shops/${SHOP}/products/${p.id}.json`, { method: "PUT", body: JSON.stringify({ tags: [...p.tags, "draft"] }) });
    }
    const missing = RETIRE.filter((n) => !products.some((p) => nameOf(p) === n));
    if (missing.length) console.log("  not found:", missing.join(" | "));
    return;
  }

  const want = designs.filter((d) => (cmd === "refresh" ? d.replaces : !d.replaces) && (!only.length || only.includes(d.slug)));
  for (const d of want) {
    for (const type of TYPES) {
      if (CUPS && type.apparel) continue;
      const template = templates.get(type.kind);
      if (cmd === "create") {
        const title = `${d.title} - ${type.suffix}`;
        if (byTitle.has(title)) { console.log("  exists, skipped:", title); continue; }
        const body = {
          title, description: description(d.title),
          blueprint_id: template.blueprint_id, print_provider_id: template.print_provider_id,
          variants: template.variants.map(({ id, price, is_enabled }) => ({ id, price, is_enabled })),
          print_areas: await printAreas(template, type, d),
          tags: ["draft", `drop: ${d.kind === "mark" ? "Marks" : "Second Shift"}`],
        };
        console.log(`  create ${title}  [${body.print_areas.map((a) => a.placeholders.map((p) => p.position).join("+")).join(", ")}]`);
        if (GO) console.log("    ->", (await api(`/shops/${SHOP}/products.json`, { method: "POST", body: JSON.stringify(body) })).id);
      } else {
        const target = byTitle.get(`${cmd === "refit" ? d.title : d.replaces} - ${type.suffix}`);
        if (!target) { console.log("  not found:", `${d.replaces} - ${type.suffix}`); continue; }
        // Same product, same id and URL: only the art changes.
        const print_areas = await printAreas(target.blueprint_id === template.blueprint_id ? target : template, type, d);
        console.log(`  ${cmd} ${target.title}`);
        if (GO) await api(`/shops/${SHOP}/products/${target.id}.json`, { method: "PUT", body: JSON.stringify({ print_areas }) });
      }
    }
  }
  console.log(`${uploads.size} print files ${GO ? "uploaded" : "would be uploaded"}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
