'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ChevronRight, LogIn, LogOut, Plus, Trash2, Wallet } from 'lucide-react';

import { useAuth } from './components/AuthProvider';
import { Avatar, Money, Sheet } from './components/ui';
import { FeedbackMessage, useFeedback } from './components/useFeedback';
import { useLanguage } from './i18n/LanguageProvider';
import { LanguageSwitcher } from './i18n/LanguageSwitcher';
import { api, apiError } from './lib/api';
import { translateError } from './lib/errors';
import { groupHref, joinHref } from './lib/routes';

type Group = {
  id: number;
  name: string;
  member_count: number;
  // Positive: the group owes you. Negative: you owe the group.
  my_balance: number;
};

export default function Home() {
  const { t } = useLanguage();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupName, setGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const groupFormFeedback = useFeedback();
  const joinGroupFeedback = useFeedback();
  const groupListFeedback = useFeedback();
  const showGroupListError = groupListFeedback.showError;

  const loadGroups = useCallback(async () => {
    try {
      const data = await api<Group[]>('/groups');
      const error = apiError(data);

      if (error) {
        showGroupListError(translateError(error, t));
        return;
      }

      setGroups(data);
    } catch {
      showGroupListError(t('apiRequestFailed'));
    }
  }, [showGroupListError, t]);

  useEffect(() => {
    // Old links used /?invite=CODE; send them to the join page.
    const codeFromUrl = new URLSearchParams(window.location.search).get('invite');

    if (codeFromUrl) {
      router.replace(joinHref(codeFromUrl.trim().toUpperCase()));
      return;
    }

    window.setTimeout(loadGroups, 0);
  }, [loadGroups, router]);

  const createGroup = async () => {
    const cleanName = groupName.trim();

    if (cleanName.length === 0) {
      groupFormFeedback.showError(t('groupNameCannotBeEmpty'));
      return;
    }

    setCreatingGroup(true);

    try {
      const newGroup = await api<Group>('/groups', {
        method: 'POST',
        body: { name: cleanName },
      });
      const error = apiError(newGroup);

      if (error) {
        groupFormFeedback.showError(translateError(error, t));
        return;
      }

      setGroups([...(groups ?? []), newGroup]);
      setGroupName('');
      groupFormFeedback.showSuccess(t('groupCreated'));
    } catch {
      groupFormFeedback.showError(t('apiRequestFailed'));
    } finally {
      setCreatingGroup(false);
    }
  };

  const deleteGroup = async (groupId: number) => {
    setDeletingGroupId(groupId);

    try {
      await api(`/groups/${groupId}`, { method: 'DELETE' });
      await loadGroups();
      groupListFeedback.showSuccess(t('groupDeleted'));
    } catch {
      groupListFeedback.showError(t('apiRequestFailed'));
    } finally {
      setDeletingGroupId(null);
      setGroupToDelete(null);
    }
  };

  const joinGroup = () => {
    const cleanCode = inviteCode.trim().toUpperCase().slice(0, 6);

    if (cleanCode.length === 0) {
      joinGroupFeedback.showError(t('inviteCodeCannotBeEmpty'));
      return;
    }

    router.push(joinHref(cleanCode));
  };

  const owedToMe = (groups ?? [])
    .filter((group) => group.my_balance > 0)
    .reduce((sum, group) => sum + group.my_balance, 0);
  const iOwe = (groups ?? [])
    .filter((group) => group.my_balance < 0)
    .reduce((sum, group) => sum - group.my_balance, 0);

  return (
    <div className="min-h-screen">
      <header className="safe-top bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
        <div className="mx-auto max-w-3xl px-5 pt-4 pb-20 sm:px-8 sm:pt-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Wallet size={20} />
              </span>
              <span className="text-lg font-bold tracking-tight">Bolu</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="rounded-full bg-white/90">
                <LanguageSwitcher />
              </div>
              <button
                onClick={() => setConfirmSignOut(true)}
                aria-label={t('signOut')}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 transition hover:bg-white/25"
              >
                <LogOut size={17} />
              </button>
            </div>
          </div>

          <p className="mt-7 text-emerald-100">
            {user ? `${user.name}` : ' '}
          </p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('yourGroups')}</h1>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-xs font-medium text-emerald-100">{t('youAreOwed')}</p>
              <p className="mt-1 text-xl font-semibold">
                <Money value={owedToMe} />
              </p>
            </div>
            <div className="rounded-2xl bg-white/10 p-4">
              <p className="text-xs font-medium text-emerald-100">{t('youOwe')}</p>
              <p className="mt-1 text-xl font-semibold">
                <Money value={iOwe} />
              </p>
            </div>
          </div>
        </div>
      </header>

      <main className="safe-bottom mx-auto -mt-12 max-w-3xl space-y-5 px-4 pb-10 sm:px-8">
        <section className="card">
          <div className="mb-3 empty:hidden">
            <FeedbackMessage feedback={groupListFeedback.feedback} />
          </div>

          {groups === null && (
            <div className="space-y-3">
              {[0, 1, 2].map((index) => (
                <div key={index} className="h-14 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          )}

          {groups?.length === 0 && <p className="empty">{t('noGroupsYet')}</p>}

          <div className="-my-1 divide-y divide-slate-100">
            {groups?.map((group) => (
              <div key={group.id} className="flex items-center gap-1">
                <Link
                  href={groupHref(group.id)}
                  className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-50"
                >
                  <Avatar name={group.name} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold">{group.name}</span>
                    <BalanceLine balance={group.my_balance} />
                  </span>
                  <ChevronRight size={20} className="text-slate-300" />
                </Link>

                <button
                  onClick={() => setGroupToDelete(group)}
                  disabled={deletingGroupId === group.id}
                  aria-label={`${t('delete')} ${group.name}`}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-300 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <section className="card">
            <h2 className="card-title">{t('createGroup')}</h2>

            <div className="space-y-3">
              <input
                className="field"
                placeholder={t('groupName')}
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createGroup()}
              />

              <button
                onClick={createGroup}
                disabled={creatingGroup}
                className="btn btn-primary w-full"
              >
                <Plus size={18} />
                {creatingGroup ? t('creating') : t('createGroup')}
              </button>

              <div className="empty:hidden">
                <FeedbackMessage feedback={groupFormFeedback.feedback} />
              </div>
            </div>
          </section>

          <section className="card">
            <h2 className="card-title">{t('joinGroup')}</h2>

            <div className="space-y-3">
              <input
                className="field font-mono tracking-[0.2em] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case"
                placeholder={t('inviteCode')}
                value={inviteCode}
                onChange={(event) =>
                  setInviteCode(event.target.value.trim().toUpperCase().slice(0, 6))
                }
                onKeyDown={(e) => e.key === 'Enter' && joinGroup()}
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
              />

              <button onClick={joinGroup} className="btn btn-secondary w-full">
                <LogIn size={18} />
                {t('joinGroup')}
              </button>

              <div className="empty:hidden">
                <FeedbackMessage feedback={joinGroupFeedback.feedback} />
              </div>
            </div>
          </section>
        </div>
      </main>

      <Sheet
        open={groupToDelete !== null}
        onClose={() => deletingGroupId === null && setGroupToDelete(null)}
      >
        <h2 className="mb-2 text-xl font-semibold">{t('areYouSure')}</h2>
        <p className="mb-1 font-medium text-slate-900">{groupToDelete?.name}</p>
        <p className="mb-6 text-slate-600">{t('deleteGroupConfirmation')}</p>

        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setGroupToDelete(null)}
            disabled={deletingGroupId !== null}
            className="btn btn-secondary"
          >
            {t('cancel')}
          </button>
          <button
            onClick={() => groupToDelete && deleteGroup(groupToDelete.id)}
            disabled={deletingGroupId !== null}
            className="btn btn-danger"
          >
            {deletingGroupId !== null ? t('deleting') : t('delete')}
          </button>
        </div>
      </Sheet>

      <Sheet open={confirmSignOut} onClose={() => setConfirmSignOut(false)}>
        <div className="mb-6 flex items-center gap-3">
          <Avatar name={user?.name ?? '?'} size="lg" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{user?.name}</p>
            <p className="truncate text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setConfirmSignOut(false)} className="btn btn-secondary">
            {t('cancel')}
          </button>
          <button onClick={signOut} className="btn btn-danger">
            <LogOut size={18} />
            {t('signOut')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

function BalanceLine({ balance }: { balance: number }) {
  const { t } = useLanguage();

  if (Math.abs(balance) < 0.01) {
    return <span className="block text-sm text-slate-400">{t('settledUp')}</span>;
  }

  return balance > 0 ? (
    <span className="block text-sm text-emerald-700">
      {t('youAreOwed')} <Money value={balance} className="font-semibold" />
    </span>
  ) : (
    <span className="block text-sm text-red-600">
      {t('youOwe')} <Money value={-balance} className="font-semibold" />
    </span>
  );
}
