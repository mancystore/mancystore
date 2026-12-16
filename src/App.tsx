
import React, { useState, useEffect, Suspense, lazy } from 'react';

import { CartProvider } from './context/CartContext';
import { useCart } from './hooks/useCart';

import { PRODUCTS } from './data/products';
import { COLLECTIONS } from './data/collections';

import { supabase } from './lib/supabase';

import {
  Product,
  ProductCategory,
  ProductVariant,
  CartItem,
} from './types/product';

import { AnnouncementBar } from './components/AnnouncementBar';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { SearchModal } from './components/SearchModal';
import { CartDrawer } from './components/CartDrawer';
import { SizeGuideModal } from './components/SizeGuideModal';

const Home = lazy(() => import('./pages/Home').then((module) => ({ default: module.Home })));
const Shop = lazy(() => import('./pages/Shop').then((module) => ({ default: module.Shop })));
const Collections = lazy(() => import('./pages/Collections').then((module) => ({ default: module.Collections })));
const ProductDetail = lazy(() => import('./pages/ProductDetail').then((module) => ({ default: module.ProductDetail })));
const About = lazy(() => import('./pages/About').then((module) => ({ default: module.About })));
const Cart = lazy(() => import('./pages/Cart').then((module) => ({ default: module.Cart })));
const Checkout = lazy(() => import('./pages/Checkout').then((module) => ({ default: module.Checkout })));
const OrderConfirmation = lazy(() => import('./pages/OrderConfirmation').then((module) => ({ default: module.OrderConfirmation })));
const AdminAccess = lazy(() => import('./pages/AdminAccess').then((module) => ({ default: module.AdminAccess })));

import type { CustomerDetails, OrderCreationResult } from './pages/Checkout';

interface CompletedOrder {
  orderId: string;
  orderNumber: string;
  trackingToken: string;
  stockReservationStatus: string;
  stockReservationExpiresAt: string;
  customerDetails: CustomerDetails;
  items: CartItem[];
  subtotal: number;
}

interface DatabaseProduct {
  id: string;
  product_code: string;
  name: string;
  slug: string;
  description: string | null;
  price: number;
}

interface DatabaseVariant {
  id: string;
  product_id: string;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  stock_count: number;
}

function AppContent() {
  const { items, subtotal, clearCart } = useCart();

  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.hash === '#/admin'
  );

  const [activePage, setActivePage] = useState<string>('home');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory>('All');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>('mnc-essentials');

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);

  const [completedOrder, setCompletedOrder] = useState<CompletedOrder | null>(null);

  // Active storefront catalogue.
  // Starts with local prototype products until Supabase data is loaded.
  const [storeProducts, setStoreProducts] = useState<Product[]>([]);

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(window.location.hash === '#/admin');
    };

    window.addEventListener('hashchange', syncRoute);
    return () => window.removeEventListener('hashchange', syncRoute);
  }, []);

  // Load approved and active products from Supabase.
  useEffect(() => {
    if (isAdminRoute) return;

    let isMounted = true;

    const loadCatalogue = async () => {
      try {
        const { data: databaseProducts, error: productsError } =
          await supabase
            .from('products')
            .select(
              'id, product_code, name, slug, description, price'
            )
            .eq('is_active', true)
            .eq('approval_status', 'approved');

        if (productsError) {
          throw productsError;
        }

        const approvedProducts =
          (databaseProducts || []) as DatabaseProduct[];

        // Keep the local prototype catalogue while the database
        // contains no publicly available products.
        if (approvedProducts.length === 0) {
          if (isMounted) {
            setStoreProducts([]);
          }
          return;
        }

        const productIds = approvedProducts.map(
          (product) => product.id
        );

        const { data: databaseVariants, error: variantsError } =
          await supabase
            .from('product_variants')
            .select(
              'id, product_id, sku, size, color_name, color_hex, stock_count'
            )
            .in('product_id', productIds)
            .eq('is_active', true);

        if (variantsError) {
          throw variantsError;
        }

        const variants =
          (databaseVariants || []) as DatabaseVariant[];

        // Map database products to their local presentation data.
        // flatMap returns either a valid Product or an empty array,
        // avoiding null values in the final Product[].
        const mappedProducts: Product[] = approvedProducts.flatMap(
          (databaseProduct): Product[] => {
            const localProduct = PRODUCTS.find(
              (product) =>
                product.sku === databaseProduct.product_code
            );

            // Only publish products with officially approved presentation assets.
            if (
              !localProduct ||
              localProduct.imageSet?.isOfficialApproved !== true ||
              localProduct.imageSet?.status !== 'OFFICIAL_APPROVED'
            ) {
              return [];
            }

            const productVariants: ProductVariant[] = variants
              .filter(
                (variant) =>
                  variant.product_id === databaseProduct.id
              )
              .map((variant) => ({
                id: variant.id,
                sku: variant.sku,
                size: variant.size,
                color: {
                  name: variant.color_name,
                  hex: variant.color_hex,
                },
                stockCount: variant.stock_count,
                isPrototype: false,
              }));

            // Skip products without active variants.
            if (productVariants.length === 0) {
              return [];
            }

            const availableColours = Array.from(
              new Map(
                productVariants.map((variant) => [
                  variant.color.name,
                  variant.color,
                ])
              ).values()
            );

            const availableSizes = Array.from(
              new Set(
                productVariants.map((variant) => variant.size)
              )
            );

            const totalStock = productVariants.reduce(
              (total, variant) => total + variant.stockCount,
              0
            );

            const databasePrice = Number(databaseProduct.price);

            const mappedProduct: Product = {
              ...localProduct,

              // Preserve local IDs for existing storefront references.
              id: localProduct.id,
              slug: localProduct.slug,

              name: databaseProduct.name,
              description:
                databaseProduct.description ||
                localProduct.description,

              price: Number.isFinite(databasePrice)
                ? databasePrice
                : localProduct.price,

              sku: databaseProduct.product_code,

              variants: productVariants,
              availableSizes,
              availableColours,

              stockCount: totalStock,
              demoStock: 'Live inventory',
            };

            return [mappedProduct];
          }
        );

        if (isMounted) {
          // Use matching database products when available.
          // Otherwise retain the prototype catalogue.
          setStoreProducts(
            mappedProducts.length > 0
              ? mappedProducts
              : []
          );
        }
      } catch (error) {
        console.error(
          'Failed to load Supabase catalogue:',
          error
        );

        // Keep the demonstration storefront working if
        // Supabase cannot be reached.
        if (isMounted) {
          setStoreProducts([]);
        }
      }
    };

    loadCatalogue();

    return () => {
      isMounted = false;
    };
  }, [isAdminRoute]);

  // Scroll to top on page navigation.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activePage, selectedProductId]);

  // Global hotkey: press '/' to open search from anywhere.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        !isSearchOpen &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
      ) {
        e.preventDefault();
        setIsSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () =>
      window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen]);

  const handleNavigate = (
    page: string,
    params?: {
      category?: string;
      collection?: string;
      productId?: string;
    }
  ) => {
    if (params?.productId) {
      setSelectedProductId(params.productId);
      setActivePage('product-detail');
      return;
    }

    if (params?.category) {
      setSelectedCategory(params.category as ProductCategory);
    } else {
      setSelectedCategory('All');
    }

    if (page === 'collections') {
      setSelectedCollectionId(
        params?.collection || 'mnc-essentials'
      );
    } else if (params?.collection) {
      setSelectedCollectionId(params.collection);
    }

    setActivePage(page);
  };

  const handleSelectProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActivePage('product-detail');
  };

  const currentProduct =
    storeProducts.find(
      (product) => product.id === selectedProductId
    ) || storeProducts[0];

  const handleContinueShopping = () => {
    setCompletedOrder(null);
    setActivePage('shop');
  };

  const handleOpenCheckout = () => {
    setActivePage('checkout');
  };

  // Save the order snapshot before clearing the shopping bag.
  const handleSubmitOrder = (
    customerDetails: CustomerDetails,
    orderResult: OrderCreationResult
  ) => {
    if (items.length === 0) return;

    if (
      !orderResult?.success ||
      !orderResult.order_id ||
      !orderResult.order_number
    ) {
      console.error('Invalid database order result:', orderResult);
      return;
    }

    const order: CompletedOrder = {
      orderId: orderResult.order_id,
      orderNumber: orderResult.order_number,
      trackingToken: orderResult.tracking_token,
      stockReservationStatus:
        orderResult.stock_reservation_status,
      stockReservationExpiresAt:
        orderResult.stock_reservation_expires_at,
      customerDetails,
      items: [...items],
      subtotal: Number(orderResult.subtotal),
    };

    setCompletedOrder(order);
    clearCart();
    setActivePage('order-confirmation');
  };

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#F5F4F0]" role="status">Loading secure access…</div>}>
        <AdminAccess />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F4F0] text-[#111111]">

      {/* Global Announcement Bar */}
      <AnnouncementBar />

      {/* Global Navigation */}
      <Navbar
        activePage={activePage}
        onNavigate={handleNavigate}
        onSearchOpen={() => setIsSearchOpen(true)}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        <Suspense fallback={
          <div className="min-h-[50vh] flex items-center justify-center" role="status" aria-live="polite">
            <span className="text-xs font-mono uppercase tracking-widest text-[#858585]">
              Loading MNC
            </span>
          </div>
        }>
        {activePage === 'home' && (
          <Home
            products={storeProducts}
            collections={COLLECTIONS}
            onSelectProduct={handleSelectProduct}
            onNavigate={handleNavigate}
          />
        )}

        {activePage === 'shop' && (
          <Shop
            products={storeProducts}
            onSelectProduct={handleSelectProduct}
            initialCategory={selectedCategory}
          />
        )}

        {activePage === 'collections' && (
          <Collections
            collections={COLLECTIONS}
            products={storeProducts}
            onSelectProduct={handleSelectProduct}
            selectedCollectionId={selectedCollectionId}
            onNavigate={handleNavigate}
          />
        )}

        {activePage === 'product-detail' && currentProduct && (
          <ProductDetail
            product={currentProduct}
            allProducts={storeProducts}
            onSelectProduct={handleSelectProduct}
            onBack={() => setActivePage('shop')}
            onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
            onOpenCheckout={handleOpenCheckout}
          />
        )}

        {activePage === 'about' && (
          <About onNavigate={handleNavigate} />
        )}

        {activePage === 'cart' && (
          <Cart
            onNavigate={handleNavigate}
            onOpenCheckout={handleOpenCheckout}
            onSelectProduct={handleSelectProduct}
          />
        )}

        {activePage === 'checkout' && (
          <Checkout
            onBackToCart={() => setActivePage('cart')}
            onContinueShopping={handleContinueShopping}
            onSubmitOrder={handleSubmitOrder}
          />
        )}

        {activePage === 'order-confirmation' && completedOrder && (
          <OrderConfirmation
          orderId={completedOrder.orderId}
          trackingToken={completedOrder.trackingToken}
          orderNumber={completedOrder.orderNumber}
          stockReservationStatus={completedOrder.stockReservationStatus}
          stockReservationExpiresAt={completedOrder.stockReservationExpiresAt}
          customerDetails={completedOrder.customerDetails}
          items={completedOrder.items}
          subtotal={completedOrder.subtotal}
          onContinueShopping={handleContinueShopping}
        />
        )}
        </Suspense>
      </main>

      {/* Global Footer */}
      <Footer
        onNavigate={handleNavigate}
        onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
      />

      {/* Search Modal */}
      <SearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectProduct={handleSelectProduct}
        products={storeProducts}
      />

      {/* Cart Drawer */}
      <CartDrawer
        onOpenCheckout={handleOpenCheckout}
        onNavigateToCart={() => setActivePage('cart')}
        onContinueShopping={() => setActivePage('shop')}
      />

      {/* Size Guide Modal */}
      <SizeGuideModal
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
        category={currentProduct?.category}
      />

    </div>
  );
}

export default function App() {
  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  );
}
