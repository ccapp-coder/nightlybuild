# Designs

Every Nightly Build print, drawn in one system: JetBrains Mono, the store's green, big type
set high on the chest, dark garments first. Designs are code (`designs.mjs`), so a change
of colour, size or placement is one edit and a re-render.

```
node designs/render.mjs              # print files -> designs/out/ (git-ignored)
python3 designs/mockups.py           # mockups -> designs/mockups/ (and checks no art hits an edge)
node designs/printify.mjs <command>  # plan; add --go to write to Printify (see "Launch")
```

## Look at these first

- `mockups/overview.jpg`: the 21 new designs on the black tee.
- `mockups/overview-refresh.jpg`: the 24 originals worth keeping, re-set.
- `mockups/<slug>.jpg`: each design on the tee front, hoodie front and (for word designs) hoodie back.

Mockups use Printify's own photos of the black Bella+Canvas 3001 tee and Gildan 18500 hoodie
with the old print painted out, and the print-area size and position measured from
Printify's own render. Real Printify mockups replace them once the products exist.

## The system

- **Placement.** Chest prints sit in the top third of the print area, about 3 inches below
  the collar (the old ones sat at the belly). Wordless marks sit over the left chest. On
  hoodies, word designs go big across the upper back with the small `>_` on the front; marks
  stay on the front, lower and wider than on the tee so they clear the drawstrings.
- **Size.** Statements are set as large as their longest line allows (about 10 inches
  wide on the tee). The tiny grey "nightly build" line and the small icons are gone.
- **Colour.** Two inks per design: `ondark` (off-white, green #3CCF5E, red, amber) for black,
  navy and charcoal, and `onlight` for white and natural. Colour means something:
  green passes, amber warns, red fails.
- **Dark first.** The store now opens every product on black and shows the black mockup
  on its card (`darkFirst` in `src/printify.ts`).
- **Files.** Apparel 4500 x 5400 px (Printify's canvas at 300 dpi), mugs 2700 x 1155 px,
  transparent PNG. Apparel goes in at x 0.5, y 0.5, scale 1.0.
- **Mugs and tumblers.** The store shows one photo of a cup, its front, and Printify wraps
  the file round the cup, so a wide design ran off both edges of that photo. Each cup file
  is now scaled from its real inked width (`cupScale` in `printify.mjs`): on a mug the ink
  may cover 31% of the file at the template's scale, on a tumbler 32% of the wrap (marks
  capped at scale 0.62), and the ink is centred. Checked on Printify's own mockups,
  2026-12-17. `node designs/printify.mjs refit --cups --go` re-applies it to the new designs.

## New designs (21)

| Slug | Design | Where |
|---|---|---|
| prompt | `>_` | left chest |
| braces | `{ }` | left chest |
| check | green check in a circle (build passed) | left chest |
| branch | a git branch that merges back | left chest |
| moon-cursor | crescent moon and a green cursor | left chest |
| wq | `:wq` | left chest |
| exit-0 | `$ exit 0` | left chest |
| one-window | the skyline, one window lit, 11:04 PM (the homepage scene) | chest |
| favorite-job | DAY JOB: 9 TO 5. / FAVORITE JOB: 9 TO 1. | chest |
| current-job | `> current_job: day` / `> favorite_job: this` | chest |
| bugging-out | BUGGING OUT in red, glitched, with a bug walking off | chest |
| tests-passing | ALL TESTS PASSING (green) | chest |
| running-on-coffee | WARNING: RUNNING ON COFFEE (amber) | chest |
| less-of-a-secret | `// making code less of a secret` | chest |
| commented-my-code | `/* commented my code. for once. */` | chest |
| kids-asleep | `while (kids.asleep) { build(); }` | chest |
| prompt-engineer | PROMPT ENGINEER (i asked nicely) | chest |
| prompted | PROMPTED, NEVER PROMPT. | chest |
| one-more-thing | `$ git commit -m "one more thing"` | chest |
| merge-conflict | `<<<<<<< me` one more feature `=======` sleep `>>>>>>> tonight` | chest |
| ctrl-z-bedtime | CTRL + Z keycaps, MY BEDTIME | chest |

## Keep 24, retire 48

Kept and re-set (same products, same URLs, new art): BUILT WHILE YOU SLEPT, SHIPPED BEATS
PERFECT, rm -rf doubts, while(alive){ build(); }, DARK MODE ISN'T A THEME IT'S A
PERSONALITY, IT'S NOT A BUG IT'S UNSCOPED, SUDO SLEEP LATER, SLEEP IS JUST OFFLINE MODE,
TURNING COFFEE INTO COMMITS, GREEN BUILD GOOD NIGHT, THE 11PM CLUB, DEPLOY ON FRIDAY I DARE
YOU, OVERNIGHT SUCCESS SEVERAL YEARS RUNNING, CEO CTO AND HEAD OF REFILLING THE PRINTER, I
READ THE DOCS SO YOU DON'T HAVE TO, IT'S NOT PROCRASTINATION IF YOU CALL IT REFACTORING,
WORK-LIFE BALANCE IS ON THE ROADMAP (Q4 PROBABLY), BUILDING IN PUBLIC PANICKING IN PRIVATE,
MY GROWTH STRATEGY HOPE AND GOOD UX, SHOWED UP FOR MYSELF AGAIN, SMALL HOURS BIG PLANS,
STILL UNDEFEATED AGAINST THE SNOOZE BUTTON, TERROR-DRIVEN DEVELOPMENT, MY DAILY STANDUP IS
GETTING OUT OF BED.

Retired, and why (the full list is `RETIRE` in `printify.mjs`):

- **Says the same thing as a keeper:** BUILD IN PUBLIC, THE STANDUP IS ME TALKING TO MYSELF,
  SHIPPING WHILE YOU'RE SLEEPING, SHIP FIRST PRETTY LATER, DONE IS A FEATURE, PUSHED TO PROD
  ON A FRIDAY, SHIP NOW SLEEP IN Q4, SLEEP IS A ROADMAP ITEM, EVERY BUG IS AN UNDOCUMENTED
  FEATURE OF THE NIGHT, STARS ALIGNED TESTS GREEN, BOOTSTRAPPED & CAFFEINATED, COMPILING
  SOMETHING GREAT, GAINS COMPILE OVERNIGHT.
- **Generic night lines** the skyline now says better: DEPLOYED PAST MIDNIGHT, MIDNIGHT
  MEETINGS, FUELED BY NIGHT, WHILE THE CITY SLEEPS, THE DREAM RUNS NIGHTLY, LATE SHIFT ON MYSELF.
- **Full-time-founder money jokes** that don't fit "day job, night build": both RUNWAY
  designs, CASH FLOW IS MY LOVE LANGUAGE, REVENUE IS A PERSONALITY TRAIT, PROFITABLE
  EVENTUALLY, PRE-REVENUE POST-DOUBT, PRODUCT-MARKET FIT IS OUT THERE SOMEWHERE, CUSTOMER
  NUMBER ONE IS ME, FOUNDER MODE: ON, EVERY HAT ONE HEAD, WEARING THE COMPANY, MY BOSS IS MY
  BACKLOG, I AUTOMATED MY JOB TO UNLOCK MORE JOBS, THE ONLY ON-TIME MEETING WAS WITH MYSELF,
  MY FIVE-YEAR PLAN IS TONIGHT'S TO-DO LIST, and QUIT THE JOB KEPT THE HOURS (the opposite
  of the story).
- **Motivational poster lines**, softer than the rest: SOLO NOT ALONE, BETTING ON MYSELF,
  COMMIT TO THE DREAM, IT'S ON, PEACEFULLY GRINDING, STILL STANDING STILL BUILDING, STARTED
  FROM A BLANK FILE, ONE PERCENT NIGHTLY, COMPOUNDING QUIETLY, POURING INTO MY OWN CUP,
  RECEIPTS NOT RESOLUTIONS, SLOW LANE RIGHT DIRECTION, PAGES BEFORE PILLOWS.

Retiring adds the `draft` tag: the products leave the store but stay in Printify, and
removing the tag brings one back. Their old links then show the store's not-found page.

## Launch (in this order)

1. **Deploy this branch.** The store only hides `draft` products once this code is live.
   Created before that, a draft appears in the shop at the next catalog refresh.
2. `node designs/printify.mjs create --go`: 84 new products (21 designs x tee, hoodie,
   mug, tumbler), all tagged `draft`, so nothing changes in the shop yet.
3. **Check them in Printify:** the real mockups, and the **hoodie cost**. A word-design
   hoodie now prints front and back, and Printify charges for the second side. The store
   prices by size and production cost, but every size of that hoodie pays the same extra,
   so the extra comes out of margin, not the price. If it's more than you want to absorb,
   raise `Hoodie=` in `RETAIL_PRICES_CENTS` or print the line on the front instead.
4. Launch a design by removing its `draft` tag in Printify (the store picks it up within
   about 10 minutes).
5. `node designs/printify.mjs refresh --go` re-arts the 24 keepers in place (same products,
   same URLs; their hoodies move to the back print too, so the same cost note applies), and
   `node designs/printify.mjs retire --go` hides the other 48.

Every command plans first and changes nothing without `--go`.
