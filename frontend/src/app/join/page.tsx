'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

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
    <main className="min-h-screen bg-gray-100 p-4 sm:p-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6">
          <LanguageSwitcher />
        </div>

        <section className="rounded-2xl bg-white p-6 shadow">
          <h1 className="text-3xl font-bold">{t('joinGroup')}</h1>

          <div className="mt-5 space-y-4">
            <p className="text-sm text-gray-500">
              {t('inviteCode')}:{' '}
              <span className="font-mono font-semibold text-black">
                {inviteCode}
              </span>
            </p>

            {group && (
              <p className="rounded-xl border border-gray-200 bg-gray-50 p-4 font-medium">
                {group.name}
              </p>
            )}

            <input
              className="w-full rounded-xl border p-3"
              placeholder={t('yourName')}
              value={userName}
              onChange={(event) => setUserName(event.target.value)}
              disabled={!group || loadingInvite || joiningGroup}
            />

            <button
              onClick={joinGroup}
              disabled={!group || loadingInvite || joiningGroup}
              className="w-full rounded-xl bg-black px-5 py-3 text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:bg-gray-400 sm:w-auto"
            >
              {joiningGroup || loadingInvite ? t('joining') : t('join')}
            </button>

            <FeedbackMessage feedback={inviteFeedback.feedback} />
          </div>
        </section>
      </div>
    </main>
  );
}
