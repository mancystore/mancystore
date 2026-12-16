/**
 * MNC STOREFRONT CONFIGURATION
 *
 * Production operating mode.
 * Purchasing remains disabled until catalogue content, payment integration,
 * production migrations and end-to-end checks have been approved.
 */

export type StorefrontMode = 'PREVIEW' | 'DEMONSTRATION' | 'PRODUCTION';

export interface StorefrontConfig {
  mode: StorefrontMode;
  allowPurchases: boolean;
  allowAddToCart: boolean;
  allowCheckout: boolean;
  allowCartQuantityChanges: boolean;
  showPrototypeLabels: boolean;
  showIndicativePrices: boolean;
}

export const STOREFRONT_CONFIG: StorefrontConfig = {
  mode: 'PRODUCTION',
  allowPurchases: false,
  allowAddToCart: false,
  allowCheckout: false,
  allowCartQuantityChanges: false,
  showPrototypeLabels: true,
  showIndicativePrices: true,
};

export const isPreviewMode = () => STOREFRONT_CONFIG.mode === 'PREVIEW';
export const isDemoMode = () => STOREFRONT_CONFIG.mode === 'DEMONSTRATION';
export const isProductionMode = () => STOREFRONT_CONFIG.mode === 'PRODUCTION';