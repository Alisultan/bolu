'use client';

import { useLanguage } from './LanguageProvider';
import { type Language, languageLabels } from './translations';

const shortLabels: Record<Language, string> = {
  kz: 'ҚАЗ',
  ru: 'РУС',
  en: 'ENG',
};

// Compact segmented control: ҚАЗ | РУС | ENG
export function LanguageSwitcher() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t('language')}
      className="inline-flex rounded-full bg-slate-900/5 p-1"
    >
      {(['kz', 'ru', 'en'] as Language[]).map((nextLanguage) => {
        const active = language === nextLanguage;

        return (
          <button
            key={nextLanguage}
            onClick={() => setLanguage(nextLanguage)}
            aria-pressed={active}
            title={languageLabels[nextLanguage]}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold tracking-wide transition ${
              active
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {shortLabels[nextLanguage]}
          </button>
        );
      })}
    </div>
  );
}
