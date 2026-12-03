'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

import { useLanguage } from '../i18n/LanguageProvider';

export function BackToGroupsLink() {
  const { t } = useLanguage();

  return (
    <Link
      href="/"
      className="-ml-2 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-900/5 hover:text-slate-900"
    >
      <ChevronLeft size={20} />
      {t('backToGroups')}
    </Link>
  );
}
