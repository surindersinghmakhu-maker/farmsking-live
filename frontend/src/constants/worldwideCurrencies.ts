/**
 * Standby Worldwide Payment Gateway Currency Configuration (15 Core Currencies).
 * Currently INACTIVE (WORLDWIDE_CURRENCIES_ENABLED = false) — India launches with INR only.
 * Enable and wire into checkout/gateway services during Worldwide Launch.
 */

export const WORLDWIDE_CURRENCIES_ENABLED = false;

export interface GatewayCurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  region: 'INDIA' | 'NEIGHBOR' | 'GLOBAL';
  decimals: number;
  recommendedGateway: 'CASHFREE' | 'RAZORPAY' | 'STRIPE';
}

export const WORLDWIDE_GATEWAY_CURRENCIES: GatewayCurrencyConfig[] = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', region: 'INDIA', decimals: 2, recommendedGateway: 'CASHFREE' },
  { code: 'NPR', symbol: 'रू', name: 'Nepalese Rupee', region: 'NEIGHBOR', decimals: 2, recommendedGateway: 'RAZORPAY' },
  { code: 'BDT', symbol: '৳', name: 'Bangladeshi Taka', region: 'NEIGHBOR', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'BTN', symbol: 'Nu.', name: 'Bhutanese Ngultrum', region: 'NEIGHBOR', decimals: 2, recommendedGateway: 'RAZORPAY' },
  { code: 'USD', symbol: '$', name: 'US Dollar', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'EUR', symbol: '€', name: 'Euro', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'SAR', symbol: '﷼', name: 'Saudi Riyal', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', region: 'GLOBAL', decimals: 0, recommendedGateway: 'STRIPE' },
  { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', region: 'GLOBAL', decimals: 2, recommendedGateway: 'STRIPE' },
];
