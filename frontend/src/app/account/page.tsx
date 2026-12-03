'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, CircleHelp, KeyRound, LogOut, ShieldCheck, Trash2 } from 'lucide-react';

import { useAuth, type CurrentUser } from '../components/AuthProvider';
import { currencyLabel, useCurrency } from '../components/CurrencyProvider';
import { Avatar, Sheet } from '../components/ui';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import { api, apiError, setToken } from '../lib/api';
import { translateError } from '../lib/errors';

export default function AccountPage() {
  const { t, language } = useLanguage();
  const { user, setUser, signOut } = useAuth();
  const { currencies, ratesUpdatedAt } = useCurrency();
  const router = useRouter();

  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState(user?.currency ?? 'KZT');
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const profileFeedback = useFeedback();
  const passwordFeedback = useFeedback(4000);
  const deleteFeedback = useFeedback(4000);

  const saveProfile = async (changes: { name?: string; currency?: string }) => {
    setSavingProfile(true);

    try {
      const data = await api<CurrentUser>('/auth/me', { method: 'PUT', body: changes });
      const error = apiError(data);

      if (error) {
        profileFeedback.showError(translateError(error, t));
        return;
      }

      setUser(data);
      profileFeedback.showSuccess(t('saved'));
    } catch {
      profileFeedback.showError(t('apiRequestFailed'));
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async () => {
    if (newPassword.length < 6) {
      passwordFeedback.showError(t('passwordTooShort'));
      return;
    }

    setChangingPassword(true);

    try {
      const data = await api('/auth/password', {
        method: 'POST',
        body: { current_password: currentPassword, new_password: newPassword },
      });
      const error = apiError(data);

      if (error) {
        passwordFeedback.showError(translateError(error, t));
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      passwordFeedback.showSuccess(t('passwordChanged'));
    } catch {
      passwordFeedback.showError(t('apiRequestFailed'));
    } finally {
      setChangingPassword(false);
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);

    try {
      const data = await api('/auth/me', { method: 'DELETE', body: { password: deletePassword } });
      const error = apiError(data);

      if (error) {
        deleteFeedback.showError(translateError(error, t));
        return;
      }

      setToken(null);
      router.replace('/login');
      signOut();
    } catch {
      deleteFeedback.showError(t('apiRequestFailed'));
    } finally {
      setDeleting(false);
    }
  };

  const ratesDate = ratesUpdatedAt
    ? new Date(ratesUpdatedAt).toLocaleString(
        { en: 'en-US', ru: 'ru-RU', kz: 'kk-KZ' }[language],
        { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }
      )
    : null;

  return (
    <div className="min-h-screen">
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/70 bg-[#f4f5f7]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link
            href="/"
            className="-ml-2 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-900/5"
          >
            <ChevronLeft size={20} />
            {t('backToGroups')}
          </Link>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-2xl space-y-5 px-4 pt-5 pb-12">
        <div className="flex items-center gap-4">
          <Avatar name={user?.name ?? '?'} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold tracking-tight">{user?.name}</h1>
            <p className="truncate text-sm text-slate-500">{user?.email}</p>
          </div>
        </div>

        <section className="card space-y-4">
          <h2 className="card-title mb-1">{t('account')}</h2>

          <div>
            <label className="label">{t('yourName')}</label>
            <div className="flex gap-2">
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
              <button
                onClick={() => saveProfile({ name })}
                disabled={savingProfile || name.trim() === user?.name}
                className="btn btn-secondary shrink-0"
              >
                {t('save')}
              </button>
            </div>
          </div>

          <div>
            <label className="label">{t('yourCurrency')}</label>
            <select
              className="field"
              value={currency}
              onChange={(e) => {
                setCurrency(e.target.value);
                saveProfile({ currency: e.target.value });
              }}
            >
              {currencies.map((code) => (
                <option key={code} value={code}>
                  {currencyLabel(code, language)}
                </option>
              ))}
            </select>
            <p className="mt-2 text-sm text-slate-500">
              {t('yourCurrencyHint')}
              {ratesDate && (
                <>
                  {' '}
                  {t('ratesUpdated')}: {ratesDate}.
                </>
              )}
            </p>
          </div>

          <div className="empty:hidden">
            <FeedbackMessage feedback={profileFeedback.feedback} />
          </div>
        </section>

        <section className="card space-y-3">
          <h2 className="card-title mb-1 flex items-center gap-2">
            <KeyRound size={18} />
            {t('changePassword')}
          </h2>
          <input
            className="field"
            type="password"
            autoComplete="current-password"
            placeholder={t('currentPassword')}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <input
            className="field"
            type="password"
            autoComplete="new-password"
            placeholder={`${t('newPassword')} · ${t('passwordHint')}`}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button
            onClick={changePassword}
            disabled={changingPassword || !currentPassword || !newPassword}
            className="btn btn-primary w-full sm:w-auto"
          >
            {changingPassword ? t('saving') : t('changePassword')}
          </button>
          <div className="empty:hidden">
            <FeedbackMessage feedback={passwordFeedback.feedback} />
          </div>
        </section>

        <section className="card space-y-3">
          <button onClick={signOut} className="btn btn-secondary w-full">
            <LogOut size={18} />
            {t('signOut')}
          </button>
          <Link href="/help" className="btn btn-secondary w-full">
            <CircleHelp size={18} />
            {t('howToUse')}
          </Link>
          <Link href="/privacy" className="btn btn-secondary w-full">
            <ShieldCheck size={18} />
            {t('privacyPolicy')}
          </Link>
          <button
            onClick={() => setDeleteOpen(true)}
            className="btn w-full text-red-600 hover:bg-red-50"
          >
            <Trash2 size={18} />
            {t('deleteAccount')}
          </button>
        </section>
      </main>

      <Sheet open={deleteOpen} onClose={() => !deleting && setDeleteOpen(false)}>
        <h2 className="mb-2 text-xl font-semibold">{t('deleteAccount')}</h2>
        <p className="mb-4 text-sm leading-relaxed text-slate-600">{t('deleteAccountDescription')}</p>
        <input
          className="field mb-4"
          type="password"
          autoComplete="current-password"
          placeholder={t('deleteAccountConfirm')}
          value={deletePassword}
          onChange={(e) => setDeletePassword(e.target.value)}
        />
        <div className="mb-4 empty:hidden">
          <FeedbackMessage feedback={deleteFeedback.feedback} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setDeleteOpen(false)} disabled={deleting} className="btn btn-secondary">
            {t('cancel')}
          </button>
          <button
            onClick={deleteAccount}
            disabled={deleting || !deletePassword}
            className="btn btn-danger"
          >
            {deleting ? t('deleting') : t('deleteAccount')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
