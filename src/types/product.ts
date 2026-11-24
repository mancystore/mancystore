
export type ProductCategory =
  | 'All'
  | 'Tees'
  | 'Shirts'
  | 'Hoodies'
  | 'Long Sleeves';

export type SellableProductCategory = Exclude<
  ProductCategory,
  'All'
>;

export type CollectionId =
  | 'mnc-essentials'
  | 'mnc-archive'
  | 'mnc-season-001';

export type CollectionName =
  | 'MNC CORE'
  | 'MNC FORM'
  | 'MNC EDITION';

export type ProductSize = string;

export interface ProductColor {
  id?: string;
  name: string;
  hex: string;
}

export type AssetStatus =
  | 'PROTOTYPE_TEMPORARY'
  | 'OFFICIAL_APPROVED';

export interface ProductImageSet {
  main: string;
  front?: string;
  back?: string;
  details?: string[];
  lifestyle?: string[];
  status: AssetStatus;
  isOfficialApproved: boolean;
  altText: string;
  fallback?: string;
}

export interface ProductVariant {
  /** Prototype ID or real Supabase UUID. */
  id: string;
  sku: string;
  size: ProductSize;
  color: ProductColor;
  stockCount: number;

  /** True: local demonstration variant. False: database-backed variant. */
  isPrototype: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  tagline?: string;
  description: string;
  price: number;
  category: SellableProductCategory;

  collectionId: CollectionId;
  collectionName: CollectionName;

  availableSizes: ProductSize[];
  availableColours: ProductColor[];

  variants?: ProductVariant[];

  imageSet?: ProductImageSet;
  images: string[];

  demoStock: string;
  stockCount: number;

  featured: boolean;
  isNewArrival?: boolean;

  fabricDetails: string[];
  fitGuide: string;
  sku: string;
}

export interface Collection {
  id: CollectionId;
  name: CollectionName;
  reference: string;
  seasonBadge: string;
  subtitle: string;
  description: string;
  bannerImage: string;
  productCount: number;
}

export interface CartItem {
  id: string;

  productId: string;

  /** Real Supabase product_variants.id. Null for local prototype variants. */
  productVariantId?: string | null;

  name: string;
  price: number;
  size: ProductSize;
  color: ProductColor;
  quantity: number;

  /** Stock snapshot captured when the item is added to the cart. */
  availableStock?: number;

  image: string;
  slug: string;
}
