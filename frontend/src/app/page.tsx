'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ChevronRight, LogIn, Plus, Trash2, Wallet } from 'lucide-react';

import { Avatar, Sheet } from './components/ui';
import { FeedbackMessage, useFeedback } from './components/useFeedback';
import { useLanguage } from './i18n/LanguageProvider';
import { LanguageSwitcher } from './i18n/LanguageSwitcher';
import { apiUrl } from './lib/api';
import { groupHref } from './lib/routes';

type Group = {
  id: number;
  name: string;
  created_by: number;
};

export default function Home() {
  const { t } = useLanguage();
  const router = useRouter();
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupName, setGroupName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [joinUserName, setJoinUserName] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [joiningGroup, setJoiningGroup] = useState(false);
  const [deletingGroupId, setDeletingGroupId] = useState<number | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<Group | null>(null);
  const groupFormFeedback = useFeedback();
  const joinGroupFeedback = useFeedback();
  const groupListFeedback = useFeedback();
  const showGroupListError = groupListFeedback.showError;

  const fetchGroups = async () => {
    try {
      const res = await fetch(apiUrl('/groups'));
      const data = await res.json();

      setGroups(data);
    } catch {
      groupListFeedback.showError(t('apiRequestFailed'));
    }
  };

  useEffect(() => {
    const codeFromUrl = new URLSearchParams(window.location.search).get(
      'invite'
    );

    if (codeFromUrl) {
      window.setTimeout(
        () => setInviteCode(codeFromUrl.trim().toUpperCase().slice(0, 6)),
        0
      );
    }

    const loadGroups = async () => {
      try {
        const res = await fetch(apiUrl('/groups'));
        const data = await res.json();

        setGroups(data);
      } catch {
        showGroupListError(t('apiRequestFailed'));
      }
    };

    loadGroups();
  }, [showGroupListError, t]);

  const createGroup = async () => {
    const cleanName = groupName.trim();

    if (cleanName.length === 0) {
      groupFormFeedback.showError(t('groupNameCannotBeEmpty'));
      return;
    }

    setCreatingGroup(true);

    try {
      const response = await fetch(
        apiUrl(`/groups?name=${encodeURIComponent(cleanName)}&created_by=1`),
        {
          method: 'POST',
        }
      );

      const newGroup = await response.json();

      if (newGroup.error || newGroup.detail) {
        groupFormFeedback.showError(
          newGroup.error === 'You already have a group with this name'
            ? t('groupWithThisNameExists')
            : newGroup.error || newGroup.detail
        );
        return;
      }

      setGroups([...groups, newGroup]);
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
      await fetch(apiUrl(`/groups/${groupId}`), {
        method: 'DELETE',
      });

      fetchGroups();
      groupListFeedback.showSuccess(t('groupDeleted'));
    } catch {
      groupListFeedback.showError(t('apiRequestFailed'));
    } finally {
      setDeletingGroupId(null);
      setGroupToDelete(null);
    }
  };

  const joinGroup = async () => {
    const cleanCode = inviteCode.trim().toUpperCase().slice(0, 6);
    const cleanName = joinUserName.trim();

    if (cleanCode.length === 0) {
      joinGroupFeedback.showError(t('inviteCodeCannotBeEmpty'));
      return;
    }

    if (cleanName.length === 0) {
      joinGroupFeedback.showError(t('userNameCannotBeEmpty'));
      return;
    }

    setJoiningGroup(true);

    try {
      const response = await fetch(apiUrl(`/groups/join/${cleanCode}`), {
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

        joinGroupFeedback.showError(
          errorMessage === 'Invalid invite code'
            ? t('invalidInviteCode')
            : errorMessage === 'User name cannot be empty'
              ? t('userNameCannotBeEmpty')
              : errorMessage
        );
        return;
      }

      joinGroupFeedback.showSuccess(
        data.already_member ? t('youAreAlreadyMember') : t('joinedGroup')
      );
      router.push(groupHref(data.group.id));
    } catch {
      joinGroupFeedback.showError(t('apiRequestFailed'));
    } finally {
      setJoiningGroup(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="safe-top bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
        <div className="mx-auto max-w-3xl px-5 pt-4 pb-20 sm:px-8 sm:pt-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Wallet size={20} />
              </span>
              <span className="text-lg font-bold tracking-tight">Bolu</span>
            </div>
            <div className="rounded-full bg-white/90">
              <LanguageSwitcher />
            </div>
          </div>

          <h1 className="mt-8 text-3xl font-bold tracking-tight sm:text-4xl">
            {t('yourGroups')}
          </h1>
          <p className="mt-1 text-emerald-100">{t('appTagline')}</p>
        </div>
      </header>

      <main className="safe-bottom mx-auto -mt-12 max-w-3xl space-y-5 px-4 pb-10 sm:px-8">
        <section className="card">
          <div className="mb-3 empty:hidden">
            <FeedbackMessage feedback={groupListFeedback.feedback} />
          </div>

          {groups.length === 0 && <p className="empty">{t('noGroupsYet')}</p>}

          <div className="-my-1 divide-y divide-slate-100">
            {groups.map((group) => (
              <div key={group.id} className="flex items-center gap-1">
                <Link
                  href={groupHref(group.id)}
                  className="-mx-2 flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-3 transition hover:bg-slate-50"
                >
                  <Avatar name={group.name} size="lg" />
                  <span className="min-w-0 flex-1 truncate text-base font-semibold">
                    {group.name}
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
                maxLength={6}
                autoCapitalize="characters"
                autoCorrect="off"
              />

              <input
                className="field"
                placeholder={t('yourName')}
                value={joinUserName}
                onChange={(event) => setJoinUserName(event.target.value)}
              />

              <button
                onClick={joinGroup}
                disabled={joiningGroup}
                className="btn btn-secondary w-full"
              >
                <LogIn size={18} />
                {joiningGroup ? t('joining') : t('joinGroup')}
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
    </div>
  );
}
