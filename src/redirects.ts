// Old product links that moved. On 2026-12-16 every hoodie moved to a new Printify product
// (JH001/OPT to Gildan 18500/Monster Digital), so its id, and the 6-character id suffix
// on its slug, changed. Old links answer with a 301 to the new product page.
//
// The pairs below are data/hoodie-id-map-2026-12-16.txt (test/redirects.test.mjs checks
// they match it). Old slugs are matched by their id suffix: a slug is the title, a dash and
// the last 6 characters of the product id (slugify in src/printify.ts), so
// "showed-up-for-myself-again-nightly-build-hoodie-0864e8" is old product ...160864e8. The
// suffix alone decides, so an old slug still redirects if the title was later edited.
import type { NBProduct } from "./types.ts";

export const HOODIE_MOVES_2026_12_16: ReadonlyArray<readonly [string, string]> = [
  ["6a64b7f5fa6c2bfd160864e8", "6b22b6c0d9a92548310912f5"],
  ["6a64b7eed37c8b2bdf0fdc50", "6b22b86686a02291fa005236"],
  ["6a64b7e5d720d050280698c4", "6b22b953850df4311d03fcc4"],
  ["6a64b7dfd37c8b2bdf0fdc3b", "6b22ba1fd73104680b014306"],
  ["6a64b7d9d720d050280698c1", "6b22baaaa9b9f2cfcf0eeced"],
  ["6a64b7d1ad038fa7b50fbc46", "6b22bb6dbd1afe2879023e50"],
  ["6a64b7cb0fdc0897750dec73", "6b22bbfbd9a9254831091925"],
  ["6a64b7c3d37c8b2bdf0fdc38", "6b22bc843e219814e7020fe8"],
  ["6a64b7bdd720d050280698ae", "6b22bd0cd73104680b0145a1"],
  ["6a64b7b6fa6c2bfd160864cd", "6b22bd9c850df4311d0401a8"],
  ["6a64b7b0d720d050280698a0", "6b22be264994c023310873ce"],
  ["6a64b7ab1c50def8930477ab", "6b22beb3d224fb958d0824cc"],
  ["6a465f301b973c4d59037323", "6b22bf551d91dee1c00a3627"],
  ["6a465f281b973c4d59037321", "6b22bfddd224fb958d08262f"],
  ["6a465f2097b48cd6f2071a73", "6b22c071098f0df1fb04e186"],
  ["6a465f15b706a0bfc50e067a", "6b22c0e6098f0df1fb04e1ed"],
  ["6a465f0a7781e2d51606161b", "6b22c15c559fc8202800d06f"],
  ["6a465f033d3b18cb590005ed", "6b22c1d0afd7b37694012b85"],
  ["6a465efa3d3b18cb590005e1", "6b22c245bd1afe28790243a9"],
  ["6a465ef31b973c4d59037280", "6b22c2df8a0798423404d311"],
  ["6a465eec01695e02c20c52ad", "6b22c33a7a91e7ddc7050568"],
  ["6a465ee5a867fdbb420b7c01", "6b22c3c0cde8127a7608b502"],
  ["6a465edea867fdbb420b7bf3", "6b22c41c098f0df1fb04e51f"],
  ["6a465ed61b973c4d59037257", "6b22c4da7add2fea940c5a6c"],
  ["6a465ecbf9d349a8fe0da97d", "6b22c54c2921bd49e40c1a35"],
  ["6a465ec3a867fdbb420b7bc7", "6b22c5bebd1afe2879024777"],
  ["6a465ebab706a0bfc50e062a", "6b22c62ddfdd47df6e032042"],
  ["6a465eafb706a0bfc50e0623", "6b22c69eafd7b37694013091"],
  ["6a465ea7e5aa0d9ddd0de384", "6b22c70d8a0798423404d8b1"],
  ["6a465e9ea867fdbb420b7bb8", "6b22c7804994c02331087cf9"],
  ["6a465e9601695e02c20c5264", "6b22c7eeafd7b376940131f7"],
  ["6a465e8ba867fdbb420b7bab", "6b22c8602921bd49e40c1cfa"],
  ["6a465e83a867fdbb420b7ba2", "6b22c8cf50244c17b40e57a2"],
  ["6a465e7c74f5a13ed907f389", "6b22c940098f0df1fb04ea98"],
  ["6a465e7401695e02c20c5243", "6b22c9afe0aa93922a0f9f15"],
  ["6a465e6e31ce86b6fd0c6dc6", "6b22ca218a0798423404dce4"],
  ["6a465e6601695e02c20c523a", "6b22ca91d224fb958d083068"],
  ["6a465e5e3d3b18cb590005a5", "6b22cb028a0798423404de20"],
  ["6a465e57b706a0bfc50e05fe", "6b22cb71bd1afe2879024e29"],
  ["6a465e5097b48cd6f20719e9", "6b22cbe28a0798423404dfd0"],
  ["6a465e48b706a0bfc50e05f8", "6b22cc517add2fea940c6277"],
  ["6a465e3d1b973c4d59037204", "6b22ccc22921bd49e40c228a"],
  ["6a465e36a867fdbb420b7b82", "6b22cd312921bd49e40c2328"],
  ["6a465e2d3d3b18cb59000591", "6b22cda2cde8127a7608bfa3"],
  ["6a465e261b973c4d590371ec", "6b22ce23d224fb958d08341b"],
  ["6a465e1fa867fdbb420b7b6d", "6b22ce94e0aa93922a0fa5d0"],
  ["6a465e181b973c4d590371e5", "6b22cf03ee74c426240db7a7"],
  ["6a465e11b706a0bfc50e05dd", "6b22cf74e0aa93922a0fa6f6"],
  ["6a465e08f9d349a8fe0da907", "6b22cfe3dfdd47df6e032b19"],
  ["6a465dff01695e02c20c51f4", "6b22d0548a0798423404e55c"],
  ["6a465df9f9d349a8fe0da8ff", "6b22d0c350244c17b40e5ffe"],
  ["6a465df1a867fdbb420b7b57", "6b22d1346fe67e7af80ff83a"],
  ["6a447e1e12e8a56bf90c667c", "6b22d1a48a0798423404e73b"],
  ["6a447e1529162f58bd086902", "6b22d2178a0798423404e805"],
  ["6a447e0c6ffc0e3b360d26ea", "6b22d2858a0798423404e939"],
  ["6a447e0112e8a56bf90c6634", "6b22d2f630907bdde60281aa"],
  ["6a447df9837faa324c0d4480", "6b22d3655608fdda840a0a90"],
  ["6a447df1b038d24b3201d510", "6b22d3d6924f4dc538013dcf"],
  ["6a447de9837faa324c0d4471", "6b22d4450a7479b1ab0a4107"],
  ["6a447de1837faa324c0d446b", "6b22d4b636c011647e07f7e6"],
  ["6a447dda17d1547c160637b8", "6b22d525086ac3b325030140"],
  ["6a447dd0a03f30df7e085cbf", "6b22d5973735c96bd002a973"],
  ["6a447dc717d1547c160637ae", "6b22d60513357c2d5d08ccd6"],
  ["6a447dbf315ea31de6096b23", "6b22d677349298a656095b7f"],
  ["6a447db7a03f30df7e085cad", "6b22d6e613357c2d5d08cdd3"],
  ["6a447dad315ea31de6096b0f", "6b22d75720492c39740a174a"],
  ["6a447da517d1547c1606379d", "6b22d7c66d7d9d1f7c0bead8"],
  ["6a447d9b6ffc0e3b360d269e", "6b22d8383715fb3e4a05b140"],
  ["6a447d936ffc0e3b360d269a", "6b22d8a636c011647e07fc91"],
  ["6a447d89315ea31de6096afd", "6b22d91836c011647e07fce7"],
  ["6a447d82837faa324c0d442d", "6b22d987086ac3b32503055b"],
  ["6a447d7ba03f30df7e085c85", "6b22d9f915cf6ec2c6065e56"],
];

// On 2026-12-17, 48 original designs were hidden (tagged "draft" in Printify; see
// designs/README.md), and the hoodie of every one of them was a target above. An old link
// whose new hoodie is hidden goes on to the closest live design instead: hidden hoodie id,
// then the live hoodie that stands in for it. If a hidden design comes back, its own page
// wins again (movedProduct tries the direct target first), so nothing here needs undoing.
export const RETIRED_HOODIES_2026_12_17: ReadonlyArray<readonly [string, string]> = [
  ["6b22d0c350244c17b40e5ffe", "6b22d2178a0798423404e805"], // BETTING ON MYSELF -> rm -rf doubts
  ["6b22d91836c011647e07fce7", "6b22c62ddfdd47df6e032042"], // BOOTSTRAPPED & CAFFEINATED -> TURNING COFFEE INTO COMMITS
  ["6b22cbe28a0798423404dfd0", "6b22d4b636c011647e07f7e6"], // BUILD IN PUBLIC -> BUILDING IN PUBLIC PANICKING IN PRIVATE
  ["6b22d525086ac3b325030140", "6b22c33a7a91e7ddc7050568"], // CASH FLOW IS MY LOVE LANGUAGE -> MY GROWTH STRATEGY: HOPE AND GOOD UX
  ["6b22cb71bd1afe2879024e29", "6b2409dd6afbee24f20eb008"], // COMMIT TO THE DREAM -> GIT COMMIT -M "ONE MORE THING"
  ["6b22c9afe0aa93922a0f9f15", "6b22cb028a0798423404de20"], // COMPILING SOMETHING GREAT -> GREEN BUILD, GOOD NIGHT
  ["6b22bb6dbd1afe2879023e50", "6b22d6e613357c2d5d08cdd3"], // COMPOUNDING QUIETLY -> OVERNIGHT SUCCESS SEVERAL YEARS RUNNING
  ["6b22d677349298a656095b7f", "6b22c5bebd1afe2879024777"], // CUSTOMER NUMBER ONE IS ME -> CEO, CTO, AND HEAD OF REFILLING THE PRINTER
  ["6b22ca218a0798423404dce4", "6b22d3655608fdda840a0a90"], // DEPLOYED PAST MIDNIGHT -> DEPLOY ON FRIDAY I DARE YOU
  ["6b22d2f630907bdde60281aa", "6b22d3d6924f4dc538013dcf"], // DONE IS A FEATURE -> SHIPPED BEATS PERFECT
  ["6b22c245bd1afe28790243a9", "6b22d1a48a0798423404e73b"], // EVERY BUG IS AN UNDOCUMENTED FEATURE OF THE NIGHT -> IT'S NOT A BUG IT'S UNSCOPED
  ["6b22d0548a0798423404e55c", "6b22c5bebd1afe2879024777"], // EVERY HAT, ONE HEAD -> CEO, CTO, AND HEAD OF REFILLING THE PRINTER
  ["6b22cfe3dfdd47df6e032b19", "6b22c5bebd1afe2879024777"], // FOUNDER MODE: ON -> CEO, CTO, AND HEAD OF REFILLING THE PRINTER
  ["6b22ccc22921bd49e40c228a", "6b22bbfbd9a9254831091925"], // FUELED BY NIGHT -> THE 11PM CLUB
  ["6b22beb3d224fb958d0824cc", "6b22d9f915cf6ec2c6065e56"], // GAINS COMPILE OVERNIGHT -> BUILT WHILE YOU SLEPT
  ["6b22c1d0afd7b37694012b85", "6b24096de5e172d7b60768c3"], // I AUTOMATED MY JOB TO UNLOCK MORE JOBS -> DAY JOB 9 TO 5, FAVORITE JOB 9 TO 1
  ["6b22cda2cde8127a7608bfa3", "6b24091fcaf97f21e40bc163"], // IT'S ON -> >_ THE PROMPT
  ["6b22bc843e219814e7020fe8", "6b22b6c0d9a92548310912f5"], // LATE SHIFT ON MYSELF -> SHOWED UP FOR MYSELF AGAIN
  ["6b22cf74e0aa93922a0fa6f6", "6b22c8602921bd49e40c1cfa"], // MIDNIGHT MEETINGS -> MY DAILY STANDUP IS GETTING OUT OF BED
  ["6b22c7804994c02331087cf9", "6b240978e4c4a880de07179c"], // MY BOSS IS MY BACKLOG -> > FAVORITE_JOB: THIS
  ["6b22bfddd224fb958d08262f", "6b22c7eeafd7b376940131f7"], // MY FIVE-YEAR PLAN IS TONIGHT'S TO-DO LIST -> WORK-LIFE BALANCE IS ON THE ROADMAP (Q4, PROBABLY)
  ["6b22bd9c850df4311d0401a8", "6b22b6c0d9a92548310912f5"], // ONE PERCENT, NIGHTLY -> SHOWED UP FOR MYSELF AGAIN
  ["6b22b86686a02291fa005236", "6b22c41c098f0df1fb04e51f"], // PAGES BEFORE PILLOWS -> I READ THE DOCS SO YOU DON'T HAVE TO
  ["6b22cd312921bd49e40c2328", "6b22d2858a0798423404e939"], // PEACEFULLY GRINDING -> while(alive){ build(); }
  ["6b22ba1fd73104680b014306", "6b22b6c0d9a92548310912f5"], // POURING INTO MY OWN CUP -> SHOWED UP FOR MYSELF AGAIN
  ["6b22d8383715fb3e4a05b140", "6b22d2178a0798423404e805"], // PRE-REVENUE POST-DOUBT -> rm -rf doubts
  ["6b22c4da7add2fea940c5a6c", "6b22c33a7a91e7ddc7050568"], // PRODUCT-MARKET FIT IS OUT THERE SOMEWHERE -> MY GROWTH STRATEGY: HOPE AND GOOD UX
  ["6b22d987086ac3b32503055b", "6b22d6e613357c2d5d08cdd3"], // PROFITABLE EVENTUALLY -> OVERNIGHT SUCCESS SEVERAL YEARS RUNNING
  ["6b22c2df8a0798423404d311", "6b22d3655608fdda840a0a90"], // PUSHED TO PROD ON A FRIDAY, LIVING ON THE EDGE -> DEPLOY ON FRIDAY I DARE YOU
  ["6b22d75720492c39740a174a", "6b24096de5e172d7b60768c3"], // QUIT THE JOB KEPT THE HOURS -> DAY JOB 9 TO 5, FAVORITE JOB 9 TO 1
  ["6b22baaaa9b9f2cfcf0eeced", "6b22d3d6924f4dc538013dcf"], // RECEIPTS, NOT RESOLUTIONS -> SHIPPED BEATS PERFECT
  ["6b22d8a636c011647e07fc91", "6b22c15c559fc8202800d06f"], // REVENUE IS A PERSONALITY TRAIT -> DARK MODE ISN'T A THEME, IT'S A PERSONALITY
  ["6b22d60513357c2d5d08ccd6", "6b22d4b636c011647e07f7e6"], // RUNWAY ANXIETY PREMIUM EDITION -> BUILDING IN PUBLIC PANICKING IN PRIVATE
  ["6b22c3c0cde8127a7608b502", "6b22c0e6098f0df1fb04e1ed"], // RUNWAY: TECHNICALLY STILL A RUNWAY -> TERROR-DRIVEN DEVELOPMENT
  ["6b22d4450a7479b1ab0a4107", "6b22d3d6924f4dc538013dcf"], // SHIP FIRST PRETTY LATER -> SHIPPED BEATS PERFECT
  ["6b22c071098f0df1fb04e186", "6b22c7eeafd7b376940131f7"], // SHIP NOW, SLEEP IN Q4 -> WORK-LIFE BALANCE IS ON THE ROADMAP (Q4, PROBABLY)
  ["6b22d1346fe67e7af80ff83a", "6b22d9f915cf6ec2c6065e56"], // SHIPPING WHILE YOU'RE SLEEPING -> BUILT WHILE YOU SLEPT
  ["6b22d7c66d7d9d1f7c0bead8", "6b22c69eafd7b37694013091"], // SLEEP IS A ROADMAP ITEM -> SLEEP IS JUST OFFLINE MODE
  ["6b22b953850df4311d03fcc4", "6b22d6e613357c2d5d08cdd3"], // SLOW LANE, RIGHT DIRECTION -> OVERNIGHT SUCCESS SEVERAL YEARS RUNNING
  ["6b22cf03ee74c426240db7a7", "6b240961e5e172d7b60768b1"], // SOLO, NOT ALONE -> ONE WINDOW STILL ON
  ["6b22c940098f0df1fb04ea98", "6b24098e6afbee24f20eaf85"], // STARS ALIGNED, TESTS GREEN -> ALL TESTS PASSING
  ["6b22ce94e0aa93922a0fa5d0", "6b24091fcaf97f21e40bc163"], // STARTED FROM A BLANK FILE -> >_ THE PROMPT
  ["6b22ca91d224fb958d083068", "6b22d2858a0798423404e939"], // STILL STANDING, STILL BUILDING -> while(alive){ build(); }
  ["6b22cc517add2fea940c6277", "6b22be264994c023310873ce"], // THE DREAM RUNS NIGHTLY -> SMALL HOURS, BIG PLANS
  ["6b22c54c2921bd49e40c1a35", "6b22c8602921bd49e40c1cfa"], // THE ONLY ON-TIME MEETING WAS WITH MYSELF -> MY DAILY STANDUP IS GETTING OUT OF BED
  ["6b22d5973735c96bd002a973", "6b22c8602921bd49e40c1cfa"], // THE STANDUP IS ME TALKING TO MYSELF -> MY DAILY STANDUP IS GETTING OUT OF BED
  ["6b22ce23d224fb958d08341b", "6b22c5bebd1afe2879024777"], // WEARING THE COMPANY -> CEO, CTO, AND HEAD OF REFILLING THE PRINTER
  ["6b22bd0cd73104680b0145a1", "6b240961e5e172d7b60768b1"], // WHILE THE CITY SLEEPS -> ONE WINDOW STILL ON
];
const STAND_IN = new Map<string, string>(RETIRED_HOODIES_2026_12_17);

const BY_OLD_ID = new Map<string, string>(HOODIE_MOVES_2026_12_16);
const BY_OLD_SUFFIX = new Map<string, string>(HOODIE_MOVES_2026_12_16.map(([o, n]) => [o.slice(-6), n]));

/** The new product id for an old product id or old slug, or null. */
export function movedProductId(handle: string): string | null {
  const h = handle.toLowerCase();
  const byId = BY_OLD_ID.get(h);
  if (byId) return byId;
  const m = /(?:^|-)([0-9a-f]{6})$/.exec(h);
  return (m && BY_OLD_SUFFIX.get(m[1])) || null;
}

/**
 * Where an old link now lives, or null. Only called once the handle matched no current
 * product, so a live product's own handle is never redirected. A move whose new product
 * is not in the catalog goes to the stand-in for that design, if it has one and that is
 * live; otherwise null, and so the not-found page.
 */
export function movedProduct(catalog: { products: NBProduct[] }, handle: string): NBProduct | null {
  const id = movedProductId(handle);
  if (!id) return null;
  const find = (x: string | undefined) => (x && catalog.products.find((p) => p.id === x)) || null;
  return find(id) ?? find(STAND_IN.get(id));
}
