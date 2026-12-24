// Shared types for the Nightly Build Worker.

export interface Env {
  ASSETS: Fetcher;
  CATALOG_KV: KVNamespace;

  // Secrets (wrangler secret put ...)
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  PRINTIFY_API_TOKEN: string;

  // Vars
  PRINTIFY_SHOP_ID: string;
  STRIPE_PUBLISHABLE_KEY: string;
  SITE_URL: string;
  /** "on" = Stripe Tax calculates sales tax at checkout. */
  STRIPE_TAX: string;
  /** Flat US shipping in cents. Unset = charge Printify's real cost (the default). */
  US_FLAT_SHIPPING_CENTS?: string;
  /** US carts at or above this subtotal (cents) ship free. Only used with the flat rate. */
  US_FREE_SHIPPING_OVER_CENTS?: string;
  /** "round_up" = charge Printify's real shipping plus the card fee on it, rounded up to
   *  the next whole dollar, every country. Takes priority over the flat rate. */
  SHIPPING_PRICING?: string;
  /** Card fee added to shipping before rounding, in basis points (300 = 3%). Default 300. */
  SHIPPING_FEE_BPS?: string;
  /** Retail price by product type, cents: "Hoodie=5700,Tee=2900,Mug=1900,Tumbler=4900".
   *  Overrides Printify's retail price everywhere (src/pricing.ts). */
  RETAIL_PRICES_CENTS?: string;
}

// ---- Normalized catalog shapes (what the frontend consumes) ----

export interface NBVariant {
  id: number;
  color: string;
  colorHex: string | null;
  size: string;
  price: number; // cents
  /** Printify production cost, cents. Server-side only: never sent to the browser. */
  cost?: number;
  is_enabled: boolean;
  image: string | null; // mockup keyed to this variant, if any
}

export interface NBColor {
  name: string;
  hex: string | null;
}

export interface NBProduct {
  id: string;
  handle: string;
  title: string; // display name, " - Nightly Build Hoodie" suffix removed
  kind: string | null; // what the suffix named: "Hoodie", "T-Shirt", "Ceramic Mug 11oz"
  description: string; // plain text
  tags: string[];
  productType: "Tee" | "Mug" | "Tumbler" | "Hoodie" | "Other";
  drop: string | null;
  priceMin: number; // cents
  priceMax: number; // cents
  colors: NBColor[];
  sizes: string[];
  images: string[]; // gallery, front/default first
  colorImages?: Record<string, string[]>; // colour name -> its own photos, front first
  variants: NBVariant[];
  // Needed server-side for Printify order creation:
  blueprint_id: number | null;
  print_provider_id: number | null;
}

export interface Catalog {
  updatedAt: number;
  products: NBProduct[];
}
