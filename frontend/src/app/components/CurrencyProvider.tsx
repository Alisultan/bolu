'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useLanguage } from '../i18n/LanguageProvider';
import type { Language } from '../i18n/translations';
import { api, apiError } from '../lib/api';
import { useAuth } from './AuthProvider';

type CurrencyData = {
  currencies: string[];
  // Units of each currency per 1 USD.
  rates: Record<string, number>;
  updated_at: string | null;
};

type CurrencyContextValue = {
  // The signed-in person's currency: every balance is shown in it.
  currency: string;
  currencies: string[];
  ratesUpdatedAt: string | null;
  convert: (amount: number, from: string, to?: string) => number;
  format: (amount: number, code?: string) => string;
};

const localeByLanguage: Record<Language, string> = {
  en: 'en-US',
  ru: 'ru-RU',
  kz: 'kk-KZ',
};

const wholeUnitCurrencies = new Set([
  'KZT', 'KGS', 'UZS', 'RUB', 'AMD', 'TJS', 'MNT', 'KRW', 'JPY', 'IDR', 'VND', 'HUF',
]);

const fallbackCurrencies = ['KZT', 'USD', 'EUR', 'RUB', 'KGS', 'UZS', 'TRY', 'GBP', 'CNY', 'AED'];

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [data, setData] = useState<CurrencyData | null>(null);
  const currency = user?.currency || 'KZT';

  useEffect(() => {
    api<CurrencyData>('/currencies')
      .then((result) => {
        if (!apiError(result)) setData(result);
      })
      .catch(() => {
        // Without rates, amounts in other currencies are shown unconverted.
      });
  }, []);

  const convert = useCallback(
    (amount: number, from: string, to: string = currency) => {
      if (from === to || !data) return amount;
      const fromRate = data.rates[from];
      const toRate = data.rates[to];
      if (!fromRate || !toRate) return amount;
      return (amount / fromRate) * toRate;
    },
    [data, currency]
  );

  const format = useCallback(
    (amount: number, code: string = currency) => {
      try {
        return new Intl.NumberFormat(localeByLanguage[language], {
          style: 'currency',
          currency: code,
          currencyDisplay: 'narrowSymbol',
          // Tenge, som, won... are rarely used with decimals: round them.
          maximumFractionDigits: wholeUnitCurrencies.has(code) ? 0 : 2,
          minimumFractionDigits: 0,
        }).format(amount);
      } catch {
        return `${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${code}`;
      }
    },
    [language, currency]
  );

  const value = useMemo(
    () => ({
      currency,
      currencies: data?.currencies ?? fallbackCurrencies,
      ratesUpdatedAt: data?.updated_at ?? null,
      convert,
      format,
    }),
    [currency, data, convert, format]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const context = useContext(CurrencyContext);

  if (!context) {
    throw new Error('useCurrency must be used inside CurrencyProvider');
  }

  return context;
}

// Currency name in the current language, e.g. "EUR · евро".
export function currencyLabel(code: string, language: Language) {
  try {
    const name = new Intl.DisplayNames([localeByLanguage[language]], { type: 'currency' }).of(code);
    return name && name !== code ? `${code} · ${name}` : code;
  } catch {
    return code;
  }
}
