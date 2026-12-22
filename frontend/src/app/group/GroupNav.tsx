'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  BarChart3,
  Home,
  Receipt,
  Settings,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { useLanguage } from '../i18n/LanguageProvider';
import type { TranslationKey } from '../i18n/translations';
import { groupHref, type GroupSection } from '../lib/routes';

const navItems = [
  { labelKey: 'overview', section: 'overview', icon: Home },
  { labelKey: 'expenses', section: 'expenses', icon: Receipt },
  { labelKey: 'settlements', section: 'settlements', icon: ArrowLeftRight },
  { labelKey: 'members', section: 'members', icon: Users },
  { labelKey: 'analytics', section: 'analytics', icon: BarChart3 },
  { labelKey: 'settings', section: 'settings', icon: Settings },
] satisfies {
  labelKey: TranslationKey;
  section: GroupSection;
  icon: LucideIcon;
}[];

// Group sections: a bottom tab bar on phones, a row of pills on wider screens.
export default function GroupNav() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const pathname = usePathname().replace(/\/$/, '');
  const groupId = searchParams.get('id') ?? '';

  const items = navItems.map((item) => {
    const href = groupHref(groupId, item.section);
    return { ...item, href, active: pathname === href.split('?')[0] };
  });

  return (
    <>
      <nav className="mb-6 hidden sm:block">
        <div className="inline-flex gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-slate-900/5">
          {items.map(({ labelKey, href, active, icon: Icon }) => (
            <Link
              key={labelKey}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon size={16} strokeWidth={2.2} />
              {t(labelKey)}
            </Link>
          ))}
        </div>
      </nav>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur sm:hidden">
        <div className="grid grid-cols-6">
          {items.map(({ labelKey, href, active, icon: Icon }) => (
            <Link
              key={labelKey}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 px-0.5 pt-2 pb-1.5 text-[10px] font-medium ${
                active ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition ${
                  active ? 'bg-emerald-50' : ''
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="w-full truncate text-center">{t(labelKey)}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
