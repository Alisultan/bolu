import { Suspense } from 'react';

import GroupNav from './GroupNav';
import { BackToGroupsLink } from './BackToGroupsLink';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';

type Props = {
  children: React.ReactNode;
};

export default function GroupLayout({ children }: Props) {
  return (
    <div className="min-h-screen">
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/70 bg-[#f4f5f7]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-8">
          <BackToGroupsLink />
          <LanguageSwitcher />
        </div>
      </header>

      {/* Bottom padding leaves room for the phone tab bar. */}
      <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 sm:px-8 sm:pt-8 sm:pb-12">
        {/* The group id comes from ?id=, which is only known in the browser. */}
        <Suspense fallback={null}>
          <GroupNav />
          {children}
        </Suspense>
      </main>
    </div>
  );
}
