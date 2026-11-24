
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
} from 'react';

import { CartItem, ProductColor } from '../types/product';
import { PRODUCTS } from '../data/products';
import { STOREFRONT_CONFIG } from '../config/storefront.config';

interface CartContextType {
  items: CartItem[];

  addToCart: (
    item: {
      productId: string;
      productVariantId?: string | null;
      name: string;
      price: number;
      size: string;
      color: ProductColor;
      availableStock?: number;
      image: string;
      slug: string;
    },
    quantity?: number
  ) => void;

  updateQuantity: (id: string, delta: number) => void;
  removeFromCart: (id: string) => void;
  clearCart: () => void;

  subtotal: number;
  totalItems: number;

  isCartDrawerOpen: boolean;
  setIsCartDrawerOpen: (open: boolean) => void;
  openCartDrawer: () => void;
  closeCartDrawer: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = 'mnc_streetwear_cart_demo';

// ============================================
// AVAILABLE STOCK
// ============================================

const getAvailableStock = (
  productId: string,
  size: string,
  colorName: string
): number => {
  const product = PRODUCTS.find(
    (item) => item.id === productId
  );

  if (!product) {
    return 0;
  }

  if (product.variants?.length) {
    const variant = product.variants.find(
      (item) =>
        item.size === size &&
        item.color.name === colorName
    );

    return variant?.stockCount ?? 0;
  }

  return product.stockCount ?? 0;
};

// ============================================
// CART ITEM STOCK
// ============================================

const getCartItemAvailableStock = (
  item: CartItem
): number => {
  // Database-backed variants use their captured stock snapshot.
  if (item.productVariantId) {
    return Math.max(0, item.availableStock ?? 0);
  }

  // Prototype variants continue using local demonstration stock.
  return getAvailableStock(
    item.productId,
    item.size,
    item.color.name
  );
};

// ============================================
// CART ITEM VALIDATION
// ============================================

const isValidCartItem = (item: unknown): item is CartItem => {
  if (!item || typeof item !== 'object') {
    return false;
  }

  const value = item as Record<string, unknown>;

  const color =
    typeof value.color === 'object' && value.color !== null
      ? (value.color as Record<string, unknown>)
      : null;

  const validVariantId =
    value.productVariantId === undefined ||
    value.productVariantId === null ||
    (
      typeof value.productVariantId === 'string' &&
      value.productVariantId.length > 0
    );

  const validAvailableStock =
    value.availableStock === undefined ||
    (
      typeof value.availableStock === 'number' &&
      Number.isInteger(value.availableStock) &&
      value.availableStock >= 0
    );

  return (
    typeof value.id === 'string' &&
    typeof value.productId === 'string' &&
    validVariantId &&
    validAvailableStock &&
    typeof value.name === 'string' &&
    typeof value.price === 'number' &&
    Number.isFinite(value.price) &&
    value.price >= 0 &&
    typeof value.quantity === 'number' &&
    Number.isInteger(value.quantity) &&
    value.quantity > 0 &&
    typeof value.size === 'string' &&
    color !== null &&
    typeof color.name === 'string' &&
    typeof color.hex === 'string' &&
    typeof value.image === 'string' &&
    typeof value.slug === 'string'
  );
};

// ============================================
// CART PROVIDER
// ============================================

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const isStrictPreview =
    STOREFRONT_CONFIG.mode === 'PREVIEW' &&
    !STOREFRONT_CONFIG.allowAddToCart;

  const [items, setItems] = useState<CartItem[]>(() => {
    if (isStrictPreview) {
      return [];
    }

    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (!stored) {
        return [];
      }

      const parsed: unknown = JSON.parse(stored);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter(isValidCartItem)
        .flatMap((item) => {
          const availableStock = getCartItemAvailableStock(item);

          if (availableStock <= 0) {
            return [];
          }

          return [
            {
              ...item,
              quantity: Math.min(
                item.quantity,
                availableStock
              ),
            },
          ];
        });
    } catch {
      return [];
    }
  });

  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);

  // ============================================
  // LOCAL STORAGE SYNCHRONIZATION
  // ============================================

  useEffect(() => {
    if (isStrictPreview) {
      setItems([]);
      setIsCartDrawerOpen(false);

      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore unavailable LocalStorage.
      }

      return;
    }

    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(items)
      );
    } catch {
      // Ignore LocalStorage quota errors.
    }
  }, [items, isStrictPreview]);

  // ============================================
  // ADD TO CART
  // ============================================

  const addToCart = (
    itemData: {
      productId: string;
      productVariantId?: string | null;
      name: string;
      price: number;
      size: string;
      color: ProductColor;
      availableStock?: number;
      image: string;
      slug: string;
    },
    quantity: number = 1
  ) => {
    if (
      !STOREFRONT_CONFIG.allowAddToCart ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return;
    }

    const isDatabaseVariant = Boolean(
      itemData.productVariantId
    );

    const availableStock = isDatabaseVariant
      ? Math.max(0, itemData.availableStock ?? 0)
      : getAvailableStock(
          itemData.productId,
          itemData.size,
          itemData.color.name
        );

    if (availableStock <= 0) {
      return;
    }

    const itemKey = `${itemData.productId}-${itemData.size}-${itemData.color.name}`;

    setItems((previous) => {
      const existingIndex = previous.findIndex(
        (item) => item.id === itemKey
      );

      if (existingIndex > -1) {
        const next = [...previous];
        const existingItem = next[existingIndex];

        // Do not merge different database variants into one cart item.
        if (
          existingItem.productVariantId !==
          (itemData.productVariantId ?? null)
        ) {
          return previous;
        }

        next[existingIndex] = {
          ...existingItem,
          availableStock,
          quantity: Math.min(
            existingItem.quantity + quantity,
            availableStock
          ),
        };

        return next;
      }

      return [
        ...previous,
        {
          id: itemKey,
          productId: itemData.productId,
          productVariantId: itemData.productVariantId ?? null,
          name: itemData.name,
          price: itemData.price,
          size: itemData.size,
          color: itemData.color,
          quantity: Math.min(quantity, availableStock),
          availableStock,
          image: itemData.image,
          slug: itemData.slug,
        },
      ];
    });
  };

  // ============================================
  // UPDATE QUANTITY
  // ============================================

  const updateQuantity = (id: string, delta: number) => {
    if (
      !STOREFRONT_CONFIG.allowCartQuantityChanges ||
      !Number.isInteger(delta) ||
      delta === 0
    ) {
      return;
    }

    setItems((previous) =>
      previous
        .map((item) => {
          if (item.id !== id) {
            return item;
          }

          const nextQuantity = item.quantity + delta;

          if (nextQuantity <= 0) {
            return null;
          }

          if (delta > 0) {
            const availableStock =
              getCartItemAvailableStock(item);

            if (availableStock <= item.quantity) {
              return item;
            }

            return {
              ...item,
              quantity: Math.min(
                nextQuantity,
                availableStock
              ),
            };
          }

          return {
            ...item,
            quantity: nextQuantity,
          };
        })
        .filter(
          (item): item is CartItem => item !== null
        )
    );
  };

  // ============================================
  // REMOVE FROM CART
  // ============================================

  const removeFromCart = (id: string) => {
    if (!STOREFRONT_CONFIG.allowCartQuantityChanges) {
      return;
    }

    setItems((previous) =>
      previous.filter((item) => item.id !== id)
    );
  };

  // ============================================
  // CLEAR CART
  // ============================================

  const clearCart = () => {
    setItems([]);
  };

  // ============================================
  // CART TOTALS
  // ============================================

  const subtotal = items.reduce(
    (total, item) => total + item.price * item.quantity,
    0
  );

  const totalItems = items.reduce(
    (total, item) => total + item.quantity,
    0
  );

  // ============================================
  // CART DRAWER
  // ============================================

  const openCartDrawer = () => {
    setIsCartDrawerOpen(true);
  };

  const closeCartDrawer = () => {
    setIsCartDrawerOpen(false);
  };

  // ============================================
  // PROVIDER
  // ============================================

  return (
    <CartContext.Provider
      value={{
        items,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        subtotal,
        totalItems,
        isCartDrawerOpen,
        setIsCartDrawerOpen,
        openCartDrawer,
        closeCartDrawer,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

// ============================================
// CART HOOK
// ============================================

export const useCart = () => {
  const context = useContext(CartContext);

  if (!context) {
    throw new Error(
      'useCart must be used within a CartProvider'
    );
  }

  return context;
};
