# MNC — APPLICATION ARCHITECTURE & DATA FLOW

---

## 1. ARCHITECTURAL OVERVIEW

MNC is engineered as a lean, responsive Single Page Application (SPA) built with **React 19**, **TypeScript**, **Vite**, and **Tailwind CSS v4**. It utilizes a decoupled, component-driven architecture designed to balance luxury editorial storytelling with e-commerce usability.

The storefront uses a centralized state-driven view controller in `src/App.tsx` rather than a routing package. The restricted admin screen is a hash route (`/#/admin`) so it works on static SPA hosting without a path rewrite. At the latest 2026-12-16 build, the main JavaScript asset is 494.62 kB (140.90 kB gzip); the former sub-95-kB gzip target is not currently met.

---

## 2. COMPONENT HIERARCHY

```mermaid
graph TD
    App["App.tsx (Root Controller & View Router)"]
    CP["CartProvider (src/context/CartContext.tsx)"]
    
    App --> CP
    
    %% Global Persistent Shell
    CP --> AB["AnnouncementBar.tsx (Muted/Promotional)"]
    CP --> NB["Navbar.tsx (Sticky Editorial Header)"]
    CP --> Main["Main View Router (Conditional Render)"]
    CP --> FT["Footer.tsx (Brand Philosophy & Dispatch)"]
    
    %% Global Overlays & Modals
    CP --> SM["SearchModal.tsx (Global Shortcut '/')"]
    CP --> CD["CartDrawer.tsx (Slide-out Bag / Preview Notice)"]
    CP --> SG["SizeGuideModal.tsx (Centimetres Measurement Modal)"]
    CP --> DCM["DemonstrationCheckoutModal.tsx (Simulated Sandbox)"]
    
    %% Views
    Main --> Home["Home.tsx (Flagship Campaign View)"]
    Main --> Shop["Shop.tsx (Full Catalogue)"]
    Main --> Collections["Collections.tsx (Capsule Vault)"]
    Main --> PD["ProductDetail.tsx (Garment Inspection View)"]
    Main --> About["About.tsx (Brand Manifesto)"]
    Main --> Cart["Cart.tsx (Full Bag & Order Review)"]
    
    %% Reusable UI Elements
    Home --> PC["ProductCard.tsx"]
    Shop --> PG["ProductGrid.tsx"]
    PG --> PC
    Collections --> PC
    PD --> PC
    
    %% Media & Asset Layer
    PC --> IWF["ImageWithFallback.tsx"]
    PD --> IWF
    Home --> IWF
    Collections --> IWF
    About --> IWF
    SM --> IWF
```

---

## 3. DATA ARCHITECTURE & FLOW

```mermaid
sequenceDiagram
    autonumber
    participant App as App.tsx (State Router)
    participant Data as Supabase catalogue + local approved asset registry
    participant Assets as src/config/assets.ts (Registry)
    participant Page as Active Page (Shop / Collections / PDP)
    participant Cart as CartContext.tsx (Global State)
    participant Storage as LocalStorage (Browser Cache)

    Note over App,Data: 1. Application Initialization
    App->>Data: Fetch active, approved products and active variants
    Data->>Assets: Match product codes to approved local presentation assets
    App->>Page: Passes down product and collection props
    
    Note over Page,Cart: 2. Browsing & User Interaction
    Page->>App: onSelectProduct(productId)
    App->>App: Updates activePage = 'product-detail'
    App->>Page: Renders ProductDetail with selected garment data
    
    Note over Cart,Storage: 3. Shopping Bag State Flow
    Cart->>Storage: Hydrates local cart state
    Page->>Cart: addToCart(garment, quantity)
    Cart->>Cart: Computes subtotal, items count & validates schema
    Cart->>Storage: Persists serialized cart state to LocalStorage
    Cart->>App: Opens CartDrawer for instant visual feedback
```

---

## 4. NAVIGATION & VIEW ROUTING SYSTEM

The application uses an explicit, lightweight page controller managed in `src/App.tsx`:

- **Active View State**: `activePage: 'home' | 'shop' | 'collections' | 'product-detail' | 'about' | 'cart'`
- **Navigation Handler**: `handleNavigate(page: string, params?: { category?: string; collection?: string; productId?: string })`
- **Product Selection**: `handleSelectProduct(productId: string)` sets `selectedProductId` and switches `activePage` to `'product-detail'`.
- **Scroll Memory**: A `useEffect` hook triggers `window.scrollTo({ top: 0, behavior: 'smooth' })` on every route or product transition.
- **Global Search Shortcut**: A key listener mounts on `window` listening for `/` to immediately focus and open `SearchModal.tsx`.

### Restricted Admin Access Route (Verified 2026-12-16)

- The admin access page is served at `/#/admin` through the existing hash-based SPA deployment, so it does not require a server rewrite.
- `src/pages/AdminAccess.tsx` uses Supabase email/password sign-in, then calls `auth.getUser()` and the server-side `public.is_admin()` function. Authorization errors fail closed.
- No public sign-up or role assignment is exposed by the page. The production `profiles` table currently has no rows, so no account is presently authorized.
- This client route gates the admin UI only. Protected records remain governed by database RLS and `is_admin()`; the page does not yet expose orders or customer data.
- Public storefront views remain separate from the restricted route. Purchase and checkout controls remain disabled until the production catalog, inventory, and verified payment flow are ready.

---

## 5. PRODUCT & CATALOG ARCHITECTURE

### Data Models (`src/types/product.ts`)

```typescript
// Core Product Model
export interface Product {
  id: string;                                // e.g. 'mnc-001'
  name: string;                              // e.g. 'Core Hoodie – Black'
  slug: string;                              // e.g. 'core-hoodie-black'
  tagline?: string;                          // Editorial summary
  description: string;                       // Detailed garment narrative
  price: number;                             // Price in MYR (Ringgit)
  category: SellableProductCategory;         // 'Hoodies' | 'Tees' | 'Shirts' | 'Long Sleeves'
  collectionId: CollectionId;                // 'mnc-essentials' | 'mnc-season-001' | 'mnc-archive'
  collectionName: CollectionName;            // 'MNC ESSENTIALS' | 'MNC SEASON 001' | 'MNC ARCHIVE'
  availableSizes: ProductSize[];             // ['S', 'M', 'L', 'XL']
  availableColours: ProductColor[];          // Array of { name, hex }
  variants?: ProductVariant[];               // Phase 2 variant SKU structure
  imageSet?: ProductImageSet;                // Structured views (main, front, back, details, lifestyle)
  images: string[];                          // Array of resolved URLs
  stockCount: number;                        // Aggregate stock count
  featured: boolean;                         // Flag for homepage curation
  isNewArrival?: boolean;                    // Flag for new arrivals section
  fabricDetails: string[];                   // GSM, weave, knit, and construction notes
  fitGuide: string;                          // Boxy drape and length instructions
  sku: string;                               // Unique master catalogue SKU
}
```

### Central Asset Management (`src/config/assets.ts`)
To prevent broken asset references during builds, all static imagery is registered in `src/config/assets.ts` using Vite's modern URL resolution:

```typescript
new URL('../assets/images/core_hoodie_black_1793962769736.jpg', import.meta.url).href
```

All image rendering passes through `<ImageWithFallback />`, which implements:
1. Pulsing skeleton loader (`bg-[#E8E6DF] animate-pulse`).
2. Primary image render with `lazy` loading.
3. Fallback cascade to a clean architectural SVG placeholder displaying `MNC // ASSET PENDING` if images fail.

---

## 6. CART & CHECKOUT ARCHITECTURE

```mermaid
stateDiagram-v2
    [*] --> Idle: App Mounts
    Idle --> Hydrated: CartContext reads LocalStorage
    
    state StorefrontModeCheck {
        [*] --> CheckMode
        CheckMode --> PreviewMode: mode === 'PREVIEW'
        CheckMode --> ActiveMode: mode === 'PRODUCTION' or 'DEMONSTRATION'
    }
    
    PreviewMode --> ReadOnlyNotice: Cart Drawer opens informational dialog
    ActiveMode --> CartMutations: addToCart() / updateQuantity()
    
    CartMutations --> Validated: Type & numerical bounds verified
    Validated --> Persisted: Serialized to LocalStorage
    Persisted --> CheckoutReady: Subtotal >= 0 computed
    
    CheckoutReady --> DemonstrationModal: onOpenCheckout (Simulation)
    DemonstrationModal --> OrderSubmitted: Simulated Delivery & Clear Cart
    OrderSubmitted --> Idle
```

### Cart Data Model (`src/types/product.ts`)
```typescript
export interface CartItem {
  id: string;               // Unique compound key: `${productId}-${size}-${color.name}`
  productId: string;        // Parent product identifier
  name: string;             // Garment name
  price: number;            // Unit price in MYR
  size: ProductSize;        // Selected size (e.g. 'M')
  color: ProductColor;      // Selected color object
  quantity: number;         // Selected quantity (integer > 0)
  image: string;            // Primary thumbnail URL
  slug: string;             // Product slug for reverse navigation
}
```

### Storefront Configuration Gating (`src/config/storefront.config.ts`)
The cart system is governed by a central toggle:
- When `STOREFRONT_CONFIG.mode === 'PREVIEW'`, cart modifications are locked to prevent visitors from treating prototype data as real stock.
- The current mode is `PRODUCTION`, while `allowPurchases`, `allowAddToCart`, `allowCheckout` and `allowCartQuantityChanges` are all false. Cart and checkout UI remain closed until approved products/stock and verified payment processing are ready.
- Orders are created through Supabase's `create_order_with_stock_reservation` RPC when checkout is enabled. Its direct execution is currently revoked from `anon` and `authenticated` while the storefront is closed.
