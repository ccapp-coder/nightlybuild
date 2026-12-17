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
 * is not in the catalog (deleted, unpublished) gets null, and so the not-found page.
 */
export function movedProduct(catalog: { products: NBProduct[] }, handle: string): NBProduct | null {
  const id = movedProductId(handle);
  return (id && catalog.products.find((p) => p.id === id)) || null;
}
