'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, LogIn, UserPlus, Wallet } from 'lucide-react';

import { Avatar } from '../components/ui';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import { api, apiError } from '../lib/api';
import { translateError } from '../lib/errors';
import { groupHref } from '../lib/routes';

type InviteGroup = {
  id: number;
  name: string;
  invite_code: string;
  already_member: boolean;
  // People added to the group by name who haven't joined with an account yet.
  placeholders: { id: number; name: string }[];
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
  // null: not chosen yet, 0: "I'm not on this list", otherwise a placeholder id.
  const [claimId, setClaimId] = useState<number | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [joiningGroup, setJoiningGroup] = useState(false);
  const inviteFeedback = useFeedback(4000);
  const showInviteError = inviteFeedback.showError;

  useEffect(() => {
    const loadInvite = async () => {
      try {
        const data = await api<InviteGroup>(`/groups/join/${encodeURIComponent(inviteCode)}`);
        const error = apiError(data);

        if (error) {
          showInviteError(translateError(error, t));
          setGroup(null);
          return;
        }

        if (data.already_member) {
          router.replace(groupHref(data.id));
          return;
        }

        setGroup(data);
        setClaimId(data.placeholders.length === 0 ? 0 : null);
      } catch {
        showInviteError(t('apiRequestFailed'));
      } finally {
        setLoadingInvite(false);
      }
    };

    loadInvite();
  }, [inviteCode, router, showInviteError, t]);

  const joinGroup = async () => {
    if (!group || claimId === null) return;

    setJoiningGroup(true);

    try {
      const data = await api(`/groups/join/${encodeURIComponent(inviteCode)}`, {
        method: 'POST',
        body: { claim_user_id: claimId === 0 ? null : claimId },
      });
      const error = apiError(data);

      if (error) {
        inviteFeedback.showError(translateError(error, t));
        return;
      }

      inviteFeedback.showSuccess(
        data.already_member ? t('youAreAlreadyMember') : t('joinedGroup')
      );
      router.replace(groupHref(data.group.id));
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

          <div className="mt-3 mb-5 flex items-center gap-3">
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

          <p className="mb-4 flex items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-500">
            {t('inviteCode')}
            <span className="font-mono text-base font-semibold tracking-[0.2em] text-slate-900">
              {inviteCode || '------'}
            </span>
          </p>

          {group && group.placeholders.length > 0 && (
            <div className="mb-4">
              <p className="font-semibold">{t('areYouOneOfThese')}</p>
              <p className="mb-3 text-sm text-slate-500">{t('claimDescription')}</p>

              <div className="space-y-2">
                {[...group.placeholders, { id: 0, name: '' }].map((person) => {
                  const selected = claimId === person.id;

                  return (
                    <button
                      key={person.id}
                      onClick={() => setClaimId(person.id)}
                      aria-pressed={selected}
                      className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ring-inset ${
                        selected
                          ? 'bg-emerald-50 ring-emerald-500'
                          : 'bg-white ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {person.id === 0 ? (
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                          <UserPlus size={18} />
                        </span>
                      ) : (
                        <Avatar name={person.name} />
                      )}
                      <span className="flex-1 font-medium">
                        {person.id === 0 ? t('notOnList') : person.name}
                      </span>
                      {selected && <Check size={18} className="text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            onClick={joinGroup}
            disabled={!group || loadingInvite || joiningGroup || claimId === null}
            className="btn btn-primary w-full"
          >
            <LogIn size={18} />
            {joiningGroup || loadingInvite ? t('joining') : t('join')}
          </button>

          <div className="mt-3 empty:hidden">
            <FeedbackMessage feedback={inviteFeedback.feedback} />
          </div>
        </section>
      </div>
    </div>
  );
}
