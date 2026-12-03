'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import { useLanguage } from '../i18n/LanguageProvider';
import type { TranslationKey } from '../i18n/translations';
import { groupHref, type GroupSection } from '../lib/routes';

const navItems = [
  { labelKey: 'overview', section: 'overview' },
  { labelKey: 'expenses', section: 'expenses' },
  { labelKey: 'settlements', section: 'settlements' },
  { labelKey: 'members', section: 'members' },
  { labelKey: 'analytics', section: 'analytics' },
  { labelKey: 'settings', section: 'settings' },
] satisfies { labelKey: TranslationKey; section: GroupSection }[];

export default function GroupNav() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const pathname = usePathname().replace(/\/$/, '');
  const groupId = searchParams.get('id') ?? '';

  return (
    <nav className="mb-8 overflow-x-auto">
      <div className="flex gap-2 min-w-max">
        {navItems.map((item) => {
          const href = groupHref(groupId, item.section);
          const isActive = pathname === href.split('?')[0];

          return (
            <Link
              key={item.labelKey}
              href={href}
              className={`rounded-xl px-4 py-2 text-sm font-medium ${
                isActive
                  ? 'bg-black text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-50'
              }`}
            >
              {t(item.labelKey)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
