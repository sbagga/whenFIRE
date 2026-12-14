export type CurrencyCode =
  | 'USD'
  | 'INR'
  | 'EUR'
  | 'GBP'
  | 'CAD'
  | 'AUD'
  | 'SGD'
  | 'AED'
  | 'CHF'
  | 'JPY'
  | 'NZD'
  | 'MXN'
  | 'BRL';

export interface CurrencyOption {
  code: CurrencyCode;
  symbol: string;
  name: string;
  locale: string;
  zeroDecimal?: boolean;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'en-IE' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', locale: 'en-CA' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', locale: 'en-SG' },
  { code: 'AED', symbol: 'AED', name: 'UAE Dirham', locale: 'en-AE' },
  { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', locale: 'de-CH' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', locale: 'ja-JP', zeroDecimal: true },
  { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', locale: 'en-NZ' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', locale: 'es-MX' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', locale: 'pt-BR' },
];

export const COUNTRY_SUGGESTIONS: string[] = [
  'United States',
  'India',
  'Canada',
  'United Kingdom',
  'Australia',
  'Singapore',
  'United Arab Emirates',
  'Germany',
  'Netherlands',
  'France',
  'Switzerland',
  'Ireland',
  'Spain',
  'Portugal',
  'Japan',
  'New Zealand',
  'Mexico',
  'Brazil',
];

const CURRENCY_MAP: Record<CurrencyCode, CurrencyOption> = CURRENCY_OPTIONS.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyOption>
);

export const DEFAULT_CURRENCY: CurrencyCode = 'USD';

export function normalizeCurrencyCode(raw: unknown): CurrencyCode {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase() as CurrencyCode;
    if (upper in CURRENCY_MAP) {
      return upper;
    }
  }
  return DEFAULT_CURRENCY;
}

export function getCurrencyMeta(code?: CurrencyCode | string): CurrencyOption {
  const normalized = normalizeCurrencyCode(code);
  return CURRENCY_MAP[normalized];
}

export function getCurrencySymbol(code?: CurrencyCode | string): string {
  return getCurrencyMeta(code).symbol;
}

export function formatLocationLabel(country?: string, city?: string): string {
  const cleanCity = (city || '').trim();
  const cleanCountry = (country || '').trim();
  if (cleanCity && cleanCountry) return `${cleanCity}, ${cleanCountry}`;
  return cleanCity || cleanCountry || '';
}

export function formatCurrencyValue(
  value: number,
  _compact = false,
  currencyCode: CurrencyCode | string = DEFAULT_CURRENCY
): string {
  const meta = getCurrencyMeta(currencyCode);
  if (!Number.isFinite(value)) {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      maximumFractionDigits: 0,
    }).format(0);
  }
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.code,
    maximumFractionDigits: 0,
  }).format(Math.round(value));
}

export function formatCurrencyDecimalValue(
  value: number,
  currencyCode: CurrencyCode | string = DEFAULT_CURRENCY
): string {
  const meta = getCurrencyMeta(currencyCode);
  if (!Number.isFinite(value)) {
    return new Intl.NumberFormat(meta.locale, {
      style: 'currency',
      currency: meta.code,
      minimumFractionDigits: meta.zeroDecimal ? 0 : 2,
      maximumFractionDigits: meta.zeroDecimal ? 0 : 2,
    }).format(0);
  }
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: meta.code,
    minimumFractionDigits: meta.zeroDecimal ? 0 : 1,
    maximumFractionDigits: meta.zeroDecimal ? 0 : 2,
  }).format(value);
}

export function formatCompactCurrency(
  value: number,
  currencyCode: CurrencyCode | string = DEFAULT_CURRENCY
): string {
  const meta = getCurrencyMeta(currencyCode);
  const sym = meta.symbol.length > 2 ? `${meta.symbol} ` : meta.symbol;
  if (!Number.isFinite(value)) return `${sym}0`;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);

  if (meta.code === 'INR') {
    if (abs >= 10_000_000) {
      return `${sign}${sym}${(abs / 10_000_000).toFixed(2).replace(/\.?0+$/, '')}Cr`;
    }
    if (abs >= 100_000) {
      return `${sign}${sym}${(abs / 100_000).toFixed(1).replace(/\.0$/, '')}L`;
    }
    if (abs >= 1_000) {
      return `${sign}${sym}${Math.round(abs / 1_000)}k`;
    }
    return `${sign}${sym}${Math.round(abs)}`;
  }

  if (abs >= 1_000_000_000) {
    return `${sign}${sym}${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${sym}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${sym}${Math.round(abs / 1_000)}k`;
  }
  return `${sign}${sym}${Math.round(abs)}`;
}
