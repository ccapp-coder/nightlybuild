// Nightly Build designs, one system. Each design is HTML/SVG drawn on a 1500 x 1800 CSS px
// canvas (rendered at 3x: 4500 x 5400 px, Printify's apparel canvas at 300 dpi) and a
// 900 x 385 mug canvas (2700 x 1155 px). Colours come from CSS variables, so one drawing
// prints on dark and on light garments.
//
// Placement rules (see designs/README.md):
//   chest      art sits in the top third of the print area, about 3 in below the collar
//   leftchest  small mark over the wearer's left chest (viewer's right), about 3.5 in wide
//   back       hoodies only: the big line across the upper back, with a small mark in front
//
// Fields: slug, title (Printify title before " - Nightly Build <Kind>"), kind ("word" or
// "mark"), placement, front (HTML), back (HTML, optional), mug (HTML), tags.

export const COLORWAYS = {
  ondark: { ink: "#EDEBE4", dim: "#8A939E", green: "#3CCF5E", red: "#FF4D4D", amber: "#FFB020", lamp: "#FFC861", line: "#3A4552" },
  onlight: { ink: "#0B0D10", dim: "#5B636D", green: "#1E9E45", red: "#D7263D", amber: "#C47A00", lamp: "#E09A1A", line: "#B9C0C8" },
};

// ---------- shared pieces ----------

/** The terminal prompt: a green chevron and a block cursor. Size is the chevron height in px. */
export const prompt = (size, cursor = "var(--ink)") => `
<svg width="${size * 1.9}" height="${size}" viewBox="0 0 190 100" style="display:block">
  <path d="M10 12 L58 50 L10 88" fill="none" stroke="var(--green)" stroke-width="15" stroke-linecap="square" stroke-linejoin="miter"/>
  <rect x="82" y="78" width="96" height="16" fill="${cursor}"/>
</svg>`;

const bug = (size, fill = "var(--ink)") => `
<svg width="${size}" height="${size}" viewBox="0 0 100 100" style="display:block">
  <g fill="none" stroke="${fill}" stroke-width="6" stroke-linecap="round">
    <path d="M30 40 L14 30 M30 55 L10 55 M30 70 L14 82 M70 40 L86 30 M70 55 L90 55 M70 70 L86 82 M42 22 L34 10 M58 22 L66 10"/>
  </g>
  <ellipse cx="50" cy="30" rx="13" ry="10" fill="${fill}"/>
  <ellipse cx="50" cy="60" rx="21" ry="27" fill="${fill}"/>
  <path d="M50 36 L50 86" stroke="var(--bg, transparent)" stroke-width="3"/>
</svg>`;

const check = (size) => `
<svg width="${size}" height="${size}" viewBox="0 0 100 100" style="display:block">
  <circle cx="50" cy="50" r="42" fill="none" stroke="var(--green)" stroke-width="9"/>
  <path d="M30 52 L44 66 L71 36" fill="none" stroke="var(--green)" stroke-width="10" stroke-linecap="square"/>
</svg>`;

const warn = (size) => `
<svg width="${size * 1.1}" height="${size}" viewBox="0 0 110 100" style="display:block">
  <path d="M55 8 L104 94 L6 94 Z" fill="none" stroke="var(--amber)" stroke-width="9" stroke-linejoin="round"/>
  <rect x="50" y="38" width="10" height="30" fill="var(--amber)"/><rect x="50" y="75" width="10" height="10" fill="var(--amber)"/>
</svg>`;

const keycap = (label, w) => `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:${w}px;height:120px;padding:0 26px;border:8px solid var(--ink);border-bottom-width:18px;border-radius:22px;font-weight:700;font-size:64px;letter-spacing:.04em">${label}</span>`;

/** Wrapper that places art in the chest zone of the apparel canvas. */
const chest = (inner, top = 150, scale = 1) => `<div class="zone" style="top:${top}px"><div style="display:flex;flex-direction:column;align-items:center;transform:scale(${scale});transform-origin:top center">${inner}</div></div>`;
const backZone = (inner, scale = 1) => `<div class="zone" style="top:240px"><div style="display:flex;flex-direction:column;align-items:center;transform:scale(${scale});transform-origin:top center">${inner}</div></div>`;
const leftChest = (inner) => `<div class="zone lc">${inner}</div>`;
const mugZone = (inner) => `<div class="mugzone">${inner}</div>`;

// ---------- the skyline (signature graphic) ----------
// Line-drawn so it prints cleanly on dark and light cotton: outlined towers, a handful of
// unlit windows, a moon, and one window lit with a lamp and a laptop, at 11:04 PM.
function skyline(w) {
  const towers = [
    [0, 150, 70], [74, 95, 62], [140, 175, 54], [198, 120, 80], [282, 60, 64], [350, 140, 58],
    [412, 100, 76], [492, 170, 50], [546, 85, 70], [620, 130, 66], [690, 165, 60],
  ];
  const H = 330;
  let out = "";
  for (const [x, top, tw] of towers) {
    out += `<rect x="${x + 3}" y="${top}" width="${tw - 6}" height="${H - top}" fill="none" stroke="var(--line)" stroke-width="5"/>`;
    for (let wy = top + 18; wy < H - 24; wy += 26) {
      for (let wx = x + 14; wx < x + tw - 18; wx += 18) {
        if ((wx * 7 + wy * 3) % 5 === 0) out += `<rect x="${wx}" y="${wy}" width="7" height="10" fill="var(--line)"/>`;
      }
    }
  }
  // Our tower and our window.
  out += `<rect x="282" y="60" width="64" height="270" fill="none" stroke="var(--dim)" stroke-width="6"/>`;
  out += `<rect x="296" y="112" width="36" height="30" fill="var(--lamp)"/>`;
  out += `<path d="M300 138 h28 M306 138 l2 -10 h12 l-2 10" stroke="var(--bgink)" stroke-width="3" fill="none"/>`;
  out += `<circle cx="314" cy="127" r="40" fill="var(--lamp)" opacity=".18"/>`;
  return `<svg width="${w}" height="${(w * 360) / 750}" viewBox="0 0 750 360" style="display:block;overflow:visible">
    <circle cx="640" cy="40" r="26" fill="none" stroke="var(--ink)" stroke-width="6"/>
    <circle cx="653" cy="32" r="24" fill="var(--bgink)"/>
    ${out}
    <line x1="-20" y1="330" x2="770" y2="330" stroke="var(--dim)" stroke-width="6"/>
  </svg>`;
}


/** Glitched text: the word is cut into horizontal bands and two bands slip sideways.
 *  Pure clip-path on copies of the same text, so it stays one flat colour (one ink). */
const glitch = (text, size, color = "var(--red)") => {
  const bands = [[0, 41, 0], [41, 55, 0.05], [55, 100, 0]];
  const layer = ([a, b, dx], i) => `<span style="${i ? "position:absolute;left:0;top:0;" : "position:relative;"}display:block;clip-path:inset(${a}% -20% ${100 - b}% -20%);transform:translateX(${dx * size}px)">${text}</span>`;
  return `<div style="position:relative;display:inline-block;font-weight:800;font-size:${size}px;line-height:1;color:${color};letter-spacing:-.02em;white-space:nowrap">${bands.map(layer).join("")}</div>`;
};

// ---------- the designs ----------

const big = (t, size = 120, color = "var(--ink)", extra = "") => `<div style="font-weight:800;font-size:${size}px;line-height:1.05;letter-spacing:-.01em;color:${color};${extra}">${t}</div>`;
const small = (t, size = 54, color = "var(--dim)") => `<div style="font-weight:500;font-size:${size}px;line-height:1.2;color:${color}">${t}</div>`;
const code = (lines, size = 84) => `<div style="font-weight:700;font-size:${size}px;line-height:1.35;text-align:left;white-space:pre">${lines.join("\n")}</div>`;
const c = (color, t) => `<span style="color:var(--${color})">${t}</span>`;
const cursorBlock = (h = 80) => `<span style="display:inline-block;width:${h * 0.55}px;height:${h}px;background:var(--ink);vertical-align:-0.12em;margin-left:.08em"></span>`;

export const DESIGNS = [
  // ---- wordless marks: left chest on apparel, centred and large on mugs ----
  {
    slug: "prompt", title: ">_ THE PROMPT", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(prompt(200)),
    mug: mugZone(prompt(170)),
  },
  {
    slug: "braces", title: "{ } SCOPE", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(big(`${c("green", "{")}&nbsp;${c("green", "}")}`, 260)),
    mug: mugZone(big(`${c("green", "{")}&nbsp;${c("green", "}")}`, 230)),
  },
  {
    slug: "check", title: "PASSED", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(check(300)),
    mug: mugZone(check(240)),
  },
  {
    slug: "branch", title: "MERGED", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(`<svg width="250" height="325" viewBox="0 0 100 130"><g fill="none" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"><path d="M28 14 V116"/><path d="M28 30 C28 44 78 40 78 54 V76 C78 90 28 86 28 100"/></g><circle cx="28" cy="14" r="11" fill="var(--ink)"/><circle cx="78" cy="65" r="12" fill="var(--green)"/><circle cx="28" cy="116" r="11" fill="var(--ink)"/></svg>`),
    mug: mugZone(`<svg width="190" height="250" viewBox="0 0 100 130"><g fill="none" stroke="var(--ink)" stroke-width="8" stroke-linecap="round"><path d="M28 14 V116"/><path d="M28 30 C28 44 78 40 78 54 V76 C78 90 28 86 28 100"/></g><circle cx="28" cy="14" r="11" fill="var(--ink)"/><circle cx="78" cy="65" r="12" fill="var(--green)"/><circle cx="28" cy="116" r="11" fill="var(--ink)"/></svg>`),
  },
  {
    slug: "moon-cursor", title: "NIGHT MODE", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(`<svg width="400" height="250" viewBox="0 0 160 100"><path d="M62 8 A44 44 0 1 0 62 92 A34 34 0 1 1 62 8 Z" fill="var(--ink)"/><rect x="92" y="76" width="56" height="12" fill="var(--green)"/></svg>`),
    mug: mugZone(`<svg width="320" height="200" viewBox="0 0 160 100"><path d="M62 8 A44 44 0 1 0 62 92 A34 34 0 1 1 62 8 Z" fill="var(--ink)"/><rect x="92" y="76" width="56" height="12" fill="var(--green)"/></svg>`),
  },
  {
    slug: "wq", title: ":wq SAVE AND QUIT", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(big(`${c("green", ":")}wq`, 250)),
    mug: mugZone(big(`${c("green", ":")}wq`, 210)),
  },

  // ---- the signature graphic ----
  {
    slug: "one-window", title: "ONE WINDOW STILL ON", kind: "word", placement: "chest", tags: ["signature"],
    front: chest(`${skyline(1040)}<div style="height:44px"></div>${small("11:04 PM", 62, "var(--lamp)")}`, 170),
    back: backZone(`${skyline(1180)}<div style="height:50px"></div>${small("11:04 PM", 70, "var(--lamp)")}`),
    mug: mugZone(`<div style="transform:scale(.62);transform-origin:center">${skyline(760)}</div>`),
  },

  // ---- your ideas ----
  {
    slug: "favorite-job", title: "DAY JOB 9 TO 5, FAVORITE JOB 9 TO 1", kind: "word", placement: "chest", tags: ["second shift"],
    front: chest(`${big("DAY JOB: 9 TO 5.", 104, "var(--dim)")}<div style="height:26px"></div>${big("FAVORITE JOB: 9 TO 1.", 104, "var(--green)")}`),
    back: backZone(`${big("DAY JOB: 9 TO 5.", 112, "var(--dim)")}<div style="height:30px"></div>${big("FAVORITE JOB: 9 TO 1.", 112, "var(--green)")}`),
    mug: mugZone(`${big("DAY JOB: 9 TO 5.", 46, "var(--dim)")}<div style="height:10px"></div>${big("FAVORITE JOB: 9 TO 1.", 46, "var(--green)")}`),
  },
  {
    slug: "current-job", title: "> FAVORITE_JOB: THIS", kind: "word", placement: "chest", tags: ["second shift"],
    front: chest(code([`${c("green", ">")} ${c("dim", "current_job:")} day`, `${c("green", ">")} ${c("dim", "favorite_job:")} this${cursorBlock(86)}`], 86), 150, 1.22),
    back: backZone(code([`${c("green", ">")} ${c("dim", "current_job:")} day`, `${c("green", ">")} ${c("dim", "favorite_job:")} this${cursorBlock(92)}`], 92), 1.15),
    mug: mugZone(code([`${c("green", ">")} ${c("dim", "current_job:")} day`, `${c("green", ">")} ${c("dim", "favorite_job:")} this${cursorBlock(40)}`], 40)),
  },
  {
    slug: "bugging-out", title: "BUGGING OUT", kind: "word", placement: "chest", tags: ["build status"],
    front: chest(`<div style="position:relative;display:inline-block">
      ${small("$ debug --at 2am", 54)}<div style="height:24px"></div>
      ${glitch("BUGGING OUT", 170)}
      <div style="position:absolute;right:-96px;top:44px;transform:rotate(32deg)">${bug(104)}</div>
    </div>`),
    back: backZone(`<div style="position:relative;display:inline-block">
      ${glitch("BUGGING OUT", 180)}
      <div style="position:absolute;right:-104px;top:-46px;transform:rotate(32deg)">${bug(110)}</div></div>`),
    mug: mugZone(`<div style="position:relative;display:inline-block">${glitch("BUGGING OUT", 96)}<div style="position:absolute;right:-64px;top:-20px;transform:rotate(28deg)">${bug(62)}</div></div>`),
  },
  {
    slug: "tests-passing", title: "ALL TESTS PASSING", kind: "word", placement: "chest", tags: ["build status"],
    front: chest(`${small("$ npm test", 54)}<div style="height:30px"></div><div style="display:flex;align-items:center;gap:40px">${check(170)}${big("ALL TESTS<br>PASSING", 130, "var(--green)", "text-align:left")}</div>`, 150, 1.1),
    back: backZone(`<div style="display:flex;align-items:center;gap:44px">${check(190)}${big("ALL TESTS<br>PASSING", 150, "var(--green)", "text-align:left")}</div>`, 1.08),
    mug: mugZone(`<div style="display:flex;align-items:center;gap:22px">${check(90)}${big("ALL TESTS<br>PASSING", 64, "var(--green)", "text-align:left")}</div>`),
  },
  {
    slug: "running-on-coffee", title: "WARNING: RUNNING ON COFFEE", kind: "word", placement: "chest", tags: ["build status"],
    front: chest(`${small("$ make coffee", 54)}<div style="height:30px"></div><div style="display:flex;align-items:center;gap:40px">${warn(160)}${big("WARNING:<br>RUNNING ON COFFEE", 104, "var(--amber)", "text-align:left")}</div>`),
    back: backZone(`<div style="display:flex;align-items:center;gap:44px">${warn(180)}${big("WARNING:<br>RUNNING ON COFFEE", 116, "var(--amber)", "text-align:left")}</div>`),
    mug: mugZone(`<div style="display:flex;align-items:center;gap:22px">${warn(84)}${big("WARNING:<br>RUNNING ON COFFEE", 52, "var(--amber)", "text-align:left")}</div>`),
  },
  {
    slug: "less-of-a-secret", title: "MAKING CODE LESS OF A SECRET", kind: "word", placement: "chest", tags: ["comments"],
    front: chest(code([`${c("green", "//")} making code`, `${c("green", "//")} less of a secret`], 104), 150, 1.15),
    back: backZone(code([`${c("green", "//")} making code`, `${c("green", "//")} less of a secret`], 112), 1.05),
    mug: mugZone(code([`${c("green", "//")} making code`, `${c("green", "//")} less of a secret`], 50)),
  },
  {
    slug: "commented-my-code", title: "COMMENTED MY CODE. FOR ONCE.", kind: "word", placement: "chest", tags: ["comments"],
    front: chest(code([`${c("dim", "/*")}`, `   commented my code.`, `   ${c("green", "for once.")}`, `${c("dim", "*/")}`], 96), 150, 1.15),
    back: backZone(code([`${c("dim", "/*")}`, `   commented my code.`, `   ${c("green", "for once.")}`, `${c("dim", "*/")}`], 104), 1.02),
    mug: mugZone(code([`${c("dim", "/*")} commented my code.`, `   ${c("green", "for once.")} ${c("dim", "*/")}`], 46)),
  },
  {
    slug: "kids-asleep", title: "WHILE (KIDS.ASLEEP) { BUILD(); }", kind: "word", placement: "chest", tags: ["second shift"],
    front: chest(code([`${c("green", "while")} (kids.asleep) {`, `    build();`, `}`], 100), 150, 1.15),
    back: backZone(code([`${c("green", "while")} (kids.asleep) {`, `    build();`, `}`], 110), 1.0),
    mug: mugZone(code([`${c("green", "while")} (kids.asleep) {`, `    build();`, `}`], 48)),
  },
  {
    slug: "prompt-engineer", title: "PROMPT ENGINEER (I ASKED NICELY)", kind: "word", placement: "chest", tags: ["prompts"],
    front: chest(`${prompt(92)}<div style="height:40px"></div>${big("PROMPT ENGINEER", 132)}<div style="height:22px"></div>${small("(i asked nicely)", 66, "var(--green)")}`),
    back: backZone(`${big("PROMPT ENGINEER", 150)}<div style="height:26px"></div>${small("(i asked nicely)", 76, "var(--green)")}`),
    mug: mugZone(`${big("PROMPT ENGINEER", 66)}<div style="height:10px"></div>${small("(i asked nicely)", 34, "var(--green)")}`),
  },
  {
    slug: "prompted", title: "PROMPTED, NEVER PROMPT", kind: "word", placement: "chest", tags: ["prompts"],
    front: chest(`${big("PROMPTED,", 150)}<div style="height:10px"></div>${big(`NEVER PROMPT.${cursorBlock(130)}`, 150, "var(--dim)")}`, 150, 1.08),
    back: backZone(`${big("PROMPTED,", 160)}<div style="height:10px"></div>${big(`NEVER PROMPT.${cursorBlock(140)}`, 160, "var(--dim)")}`),
    mug: mugZone(`${big("PROMPTED,", 70)}${big(`NEVER PROMPT.${cursorBlock(60)}`, 70, "var(--dim)")}`),
  },
  {
    slug: "one-more-thing", title: "GIT COMMIT -M \"ONE MORE THING\"", kind: "word", placement: "chest", tags: ["git"],
    front: chest(`${small("$ git commit -m", 70)}<div style="height:22px"></div>${big(c("green", "&quot;one more thing&quot;"), 128)}`),
    back: backZone(`${small("$ git commit -m", 76)}<div style="height:26px"></div>${big(c("green", "&quot;one more thing&quot;"), 140)}`),
    mug: mugZone(`${small("$ git commit -m", 34)}<div style="height:8px"></div>${big(c("green", "&quot;one more thing&quot;"), 62)}`),
  },
  {
    slug: "merge-conflict", title: "MERGE CONFLICT: ME VS. SLEEP", kind: "word", placement: "chest", tags: ["git"],
    front: chest(code([c("dim", "&lt;&lt;&lt;&lt;&lt;&lt;&lt; me"), c("green", "one more feature"), c("dim", "======="), `sleep`, c("dim", "&gt;&gt;&gt;&gt;&gt;&gt;&gt; tonight")], 96), 150, 1.15),
    back: backZone(code([c("dim", "&lt;&lt;&lt;&lt;&lt;&lt;&lt; me"), c("green", "one more feature"), c("dim", "======="), `sleep`, c("dim", "&gt;&gt;&gt;&gt;&gt;&gt;&gt; tonight")], 104), 1.3),
    mug: mugZone(code([c("dim", "&lt;&lt;&lt;&lt;&lt;&lt;&lt; me"), c("green", "one more feature"), c("dim", "======="), `sleep`, c("dim", "&gt;&gt;&gt;&gt;&gt;&gt;&gt; tonight")], 36)),
  },
  {
    slug: "exit-0", title: "$ EXIT 0", kind: "mark", placement: "leftchest", tags: ["marks"],
    front: leftChest(code([`${c("green", "$")} exit 0`], 100)),
    mug: mugZone(code([`${c("green", "$")} exit 0`], 110)),
  },
  {
    slug: "ctrl-z-bedtime", title: "CTRL+Z MY BEDTIME", kind: "word", placement: "chest", tags: ["prompts"],
    front: chest(`<div style="display:flex;align-items:center;gap:30px">${keycap("CTRL", 250)}<span style="font-weight:800;font-size:96px;color:var(--dim)">+</span>${keycap("Z", 120)}</div><div style="height:46px"></div>${big("MY BEDTIME", 140)}`, 150, 1.15),
    back: backZone(`<div style="display:flex;align-items:center;gap:30px">${keycap("CTRL", 260)}<span style="font-weight:800;font-size:100px;color:var(--dim)">+</span>${keycap("Z", 130)}</div><div style="height:50px"></div>${big("MY BEDTIME", 150)}`, 1.2),
    mug: mugZone(`<div style="transform:scale(.45);transform-origin:center;display:flex;flex-direction:column;align-items:center"><div style="display:flex;align-items:center;gap:30px">${keycap("CTRL", 250)}<span style="font-weight:800;font-size:96px;color:var(--dim)">+</span>${keycap("Z", 120)}</div><div style="height:46px"></div>${big("MY BEDTIME", 140)}</div>`),
  },
];

/** The full page for one render. side: "front" | "back" | "mug". */
export function page(design, side, colorway, fontUrl) {
  const k = COLORWAYS[colorway];
  const mug = side === "mug";
  const W = mug ? 900 : 1500, H = mug ? 385 : 1800;
  // "hoodiefront": a left-chest mark moved down and out, clear of the hood and drawstrings.
  const body = design[side === "hoodiefront" ? "front" : side];
  const hoodie = side === "hoodiefront" ? ".zone.lc { top:640px; right:70px; }" : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: "JB"; src: url("${fontUrl}") format("woff2"); font-weight: 100 800; }
:root { --ink:${k.ink}; --dim:${k.dim}; --green:${k.green}; --red:${k.red}; --amber:${k.amber}; --lamp:${k.lamp}; --line:${k.line};
  --bgink:${colorway === "ondark" ? "#16191d" : "#ffffff"}; }
html, body { margin:0; width:${W}px; height:${H}px; background:transparent; overflow:hidden; }
body { font-family:"JB", monospace; color:var(--ink); position:relative; font-variant-ligatures:none; }
.zone { position:absolute; left:0; right:0; display:flex; flex-direction:column; align-items:center; text-align:center; }
.zone.lc { top:170px; left:auto; right:170px; width:480px; white-space:nowrap; }
${hoodie}
.mugzone { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; }
</style></head><body>${body}</body></html>`;
}

// ---------- the refresh: the strongest of the original 72, re-set in this system ----------
// Same chest placement and type as the new designs; the small icons and the grey
// "nightly build" line are gone. `replaces` is the original Printify title, so the
// upload script can find the products whose art this replaces. The other 48 originals
// are listed for retirement in designs/README.md.

/** Big statement lines, sized so the longest line fills about 87% of the canvas. */
function statement(lines, accent = [], max = 150, width = 1300) {
  const longest = Math.max(...lines.map((l) => l.replace(/&[a-z]+;/g, "x").length));
  const size = Math.min(max, Math.floor(width / (0.6 * longest)));
  return lines.map((l, i) => big(l, size, accent.includes(i) ? "var(--green)" : "var(--ink)")).join(`<div style="height:${Math.round(size * 0.12)}px"></div>`);
}
const stmt = (slug, title, lines, accent, opts = {}) => ({
  slug, title, replaces: opts.replaces ?? title, kind: "word", placement: "chest", tags: ["refresh"],
  front: chest(`${opts.above ?? ""}${statement(lines, accent, opts.max)}`),
  back: backZone(`${opts.above ?? ""}${statement(lines, accent, (opts.max ?? 150) + 10, 1360)}`),
  mug: mugZone(statement(lines, accent, 72, 760)),
});
const codeStmt = (slug, title, lines, size, opts = {}) => ({
  slug, title, replaces: opts.replaces ?? title, kind: "word", placement: "chest", tags: ["refresh"],
  front: chest(code(lines, size)), back: backZone(code(lines, size + 10)), mug: mugZone(code(lines, Math.round(size * 0.46))),
});

export const REFRESH = [
  stmt("built-while-you-slept", "BUILT WHILE YOU SLEPT", ["BUILT WHILE", "YOU SLEPT."], [1], { above: `${prompt(80)}<div style="height:44px"></div>` }),
  stmt("shipped-beats-perfect", "SHIPPED BEATS PERFECT", ["SHIPPED", "BEATS PERFECT."], [0]),
  codeStmt("rm-rf-doubts", "rm -rf doubts", [`${c("green", "$")} rm -rf doubts`], 144),
  codeStmt("while-alive", "while(alive){ build(); }", [`${c("green", "while")} (alive) {`, `    build();`, `}`], 136),
  stmt("dark-mode", "DARK MODE ISN'T A THEME, IT'S A PERSONALITY", ["DARK MODE", "ISN'T A THEME.", "IT'S A", "PERSONALITY."], [2, 3]),
  stmt("unscoped", "IT'S NOT A BUG IT'S UNSCOPED", ["IT'S NOT A BUG.", "IT'S UNSCOPED."], [1]),
  codeStmt("sudo-sleep-later", "SUDO SLEEP LATER", [`${c("green", "$")} sudo sleep later`], 120),
  stmt("offline-mode", "SLEEP IS JUST OFFLINE MODE", ["SLEEP IS JUST", "OFFLINE MODE."], [1]),
  stmt("coffee-into-commits", "TURNING COFFEE INTO COMMITS", ["TURNING COFFEE", "INTO COMMITS."], [1]),
  stmt("green-build", "GREEN BUILD, GOOD NIGHT", ["GREEN BUILD,", "GOOD NIGHT."], [0], { above: `${check(130)}<div style="height:44px"></div>` }),
  stmt("11pm-club", "THE 11PM CLUB", ["THE 11PM", "CLUB."], [0], { max: 190 }),
  stmt("deploy-on-friday", "DEPLOY ON FRIDAY I DARE YOU", ["DEPLOY", "ON FRIDAY.", "I DARE YOU."], [2]),
  stmt("overnight-success", "OVERNIGHT SUCCESS SEVERAL YEARS RUNNING", ["OVERNIGHT", "SUCCESS,", "SEVERAL YEARS", "RUNNING."], [0, 1]),
  stmt("refilling-the-printer", "CEO, CTO, AND HEAD OF REFILLING THE PRINTER", ["CEO, CTO,", "AND HEAD OF", "REFILLING", "THE PRINTER."], [2, 3]),
  stmt("read-the-docs", "I READ THE DOCS SO YOU DON'T HAVE TO", ["I READ THE DOCS", "SO YOU DON'T", "HAVE TO."], [0]),
  stmt("refactoring", "IT'S NOT PROCRASTINATION IF YOU CALL IT REFACTORING", ["IT'S NOT", "PROCRASTINATION", "IF YOU CALL IT", "REFACTORING."], [3]),
  { ...stmt("work-life-roadmap", "WORK-LIFE BALANCE IS ON THE ROADMAP (Q4, PROBABLY)", ["WORK-LIFE BALANCE", "IS ON THE ROADMAP."], [0]),
    front: chest(`${statement(["WORK-LIFE", "BALANCE IS ON", "THE ROADMAP."], [0])}<div style="height:30px"></div>${small("(q4, probably)", 66, "var(--dim)")}`),
    back: backZone(`${statement(["WORK-LIFE", "BALANCE IS ON", "THE ROADMAP."], [0], 160, 1360)}<div style="height:34px"></div>${small("(q4, probably)", 72, "var(--dim)")}`) },
  stmt("panicking-in-private", "BUILDING IN PUBLIC PANICKING IN PRIVATE", ["BUILDING", "IN PUBLIC,", "PANICKING", "IN PRIVATE."], [2, 3]),
  stmt("hope-and-good-ux", "MY GROWTH STRATEGY: HOPE AND GOOD UX", ["MY GROWTH", "STRATEGY:", "HOPE AND", "GOOD UX."], [2, 3]),
  stmt("showed-up", "SHOWED UP FOR MYSELF AGAIN", ["SHOWED UP", "FOR MYSELF", "AGAIN."], [2], { max: 170 }),
  stmt("small-hours", "SMALL HOURS, BIG PLANS", ["SMALL HOURS,", "BIG PLANS."], [1], { max: 170 }),
  stmt("snooze-button", "STILL UNDEFEATED AGAINST THE SNOOZE BUTTON", ["STILL", "UNDEFEATED", "AGAINST THE", "SNOOZE BUTTON."], [0, 1]),
  stmt("terror-driven", "TERROR-DRIVEN DEVELOPMENT", ["TERROR-DRIVEN", "DEVELOPMENT."], [0]),
  stmt("daily-standup", "MY DAILY STANDUP IS GETTING OUT OF BED", ["MY DAILY", "STANDUP IS", "GETTING", "OUT OF BED."], [3]),
];
