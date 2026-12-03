'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, Wallet } from 'lucide-react';

import { Avatar } from '../components/ui';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import { apiUrl } from '../lib/api';
import { groupHref } from '../lib/routes';

type InviteGroup = {
  id: number;
  name: string;
  invite_code: string;
};

export default function JoinInvitePage() {
  // The invite code comes from ?code=, which is only known in the browser.
  return (
    <Suspense fallback={null}>
      <JoinInvite />
    </Suspense>
  );
}

function JoinInvite() {
  const { t } = useLanguage();
  const searchParams = useSearchParams();
  const router = useRouter();
  const inviteCode = (searchParams.get('code') ?? '').trim().toUpperCase();

  const [group, setGroup] = useState<InviteGroup | null>(null);
  const [userName, setUserName] = useState('');
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [joiningGroup, setJoiningGroup] = useState(false);
  const inviteFeedback = useFeedback();
  const showInviteError = inviteFeedback.showError;

  useEffect(() => {
    const loadInvite = async () => {
      try {
        const response = await fetch(apiUrl(`/groups/join/${inviteCode}`));
        const data = await response.json();

        if (data.error || data.detail) {
          const errorMessage = data.error || data.detail;

          showInviteError(
            errorMessage === 'Invalid invite code'
              ? t('invalidInviteCode')
              : errorMessage
          );
          setGroup(null);
          return;
        }

        setGroup(data);
      } catch {
        showInviteError(t('apiRequestFailed'));
      } finally {
        setLoadingInvite(false);
      }
    };

    loadInvite();
  }, [inviteCode, showInviteError, t]);

  const joinGroup = async () => {
    const cleanName = userName.trim();

    if (!group) {
      inviteFeedback.showError(t('invalidInviteCode'));
      return;
    }

    if (cleanName.length === 0) {
      inviteFeedback.showError(t('userNameCannotBeEmpty'));
      return;
    }

    setJoiningGroup(true);

    try {
      const response = await fetch(apiUrl(`/groups/join/${inviteCode}`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_name: cleanName,
        }),
      });

      const data = await response.json();

      if (data.error || data.detail) {
        const errorMessage = data.error || data.detail;

        inviteFeedback.showError(
          errorMessage === 'Invalid invite code'
            ? t('invalidInviteCode')
            : errorMessage === 'User name cannot be empty'
              ? t('userNameCannotBeEmpty')
              : errorMessage
        );
        return;
      }

      inviteFeedback.showSuccess(
        data.already_member ? t('youAreAlreadyMember') : t('joinedGroup')
      );
      router.push(groupHref(data.group.id));
    } catch {
      inviteFeedback.showError(t('apiRequestFailed'));
    } finally {
      setJoiningGroup(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-600 to-teal-700">
      <div className="safe-top safe-bottom mx-auto flex min-h-screen max-w-md flex-col px-4 py-6">
        <div className="flex items-center justify-between text-white">
          <Link href="/" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Wallet size={20} />
            </span>
            <span className="text-lg font-bold tracking-tight">Bolu</span>
          </Link>
          <div className="rounded-full bg-white/90">
            <LanguageSwitcher />
          </div>
        </div>

        <section className="card mt-auto mb-auto p-6">
          <p className="text-sm font-medium text-slate-500">{t('youAreInvited')}</p>

          <div className="mt-3 mb-6 flex items-center gap-3">
            {group ? (
              <>
                <Avatar name={group.name} size="lg" />
                <h1 className="min-w-0 truncate text-2xl font-bold tracking-tight">
                  {group.name}
                </h1>
              </>
            ) : (
              <h1 className="text-2xl font-bold tracking-tight">{t('joinGroup')}</h1>
            )}
          </div>

          <div className="space-y-3">
            <p className="flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
              {t('inviteCode')}
              <span className="font-mono text-base font-semibold tracking-[0.2em] text-slate-900">
                {inviteCode || '------'}
              </span>
            </p>

            <input
              className="field"
              placeholder={t('yourName')}
              value={userName}
              onChange={(event) => setUserName(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && joinGroup()}
              disabled={!group || loadingInvite || joiningGroup}
            />

            <button
              onClick={joinGroup}
              disabled={!group || loadingInvite || joiningGroup}
              className="btn btn-primary w-full"
            >
              <LogIn size={18} />
              {joiningGroup || loadingInvite ? t('joining') : t('join')}
            </button>

            <div className="empty:hidden">
              <FeedbackMessage feedback={inviteFeedback.feedback} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
