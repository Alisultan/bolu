'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, UserPlus, Wallet } from 'lucide-react';

import { useAuth, type CurrentUser } from '../components/AuthProvider';
import { FeedbackMessage, useFeedback } from '../components/useFeedback';
import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import { api, apiError } from '../lib/api';
import { translateError } from '../lib/errors';

type Mode = 'signIn' | 'signUp';

export default function LoginPage() {
  // ?next= is only known in the browser.
  return (
    <Suspense fallback={null}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const { t } = useLanguage();
  const { signIn } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const [mode, setMode] = useState<Mode>(
    searchParams.get('mode') === 'signup' ? 'signUp' : 'signIn'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const feedback = useFeedback(4000);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (mode === 'signUp' && name.trim().length === 0) {
      feedback.showError(t('userNameCannotBeEmpty'));
      return;
    }

    if (mode === 'signUp' && password.length < 6) {
      feedback.showError(t('passwordTooShort'));
      return;
    }

    setSubmitting(true);

    try {
      const data = await api<{ token: string; user: CurrentUser }>(
        mode === 'signIn' ? '/auth/login' : '/auth/register',
        {
          method: 'POST',
          body:
            mode === 'signIn'
              ? { email, password }
              : { name: name.trim(), email, password },
        }
      );
      const error = apiError(data);

      if (error) {
        feedback.showError(translateError(error, t));
        return;
      }

      signIn(data.token, data.user);
      // Only follow links inside the app.
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/');
    } catch {
      feedback.showError(t('apiRequestFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = () => {
    feedback.clearFeedback();
    setMode(mode === 'signIn' ? 'signUp' : 'signIn');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-600 to-teal-700">
      <div className="safe-top safe-bottom mx-auto flex min-h-screen max-w-md flex-col px-4 py-6">
        <div className="flex items-center justify-between text-white">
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

        <div className="mt-auto mb-auto">
          <h1 className="mb-1 text-3xl font-bold tracking-tight text-white">
            {mode === 'signIn' ? t('welcomeBack') : t('createAccount')}
          </h1>
          <p className="mb-6 text-emerald-100">{t('appTagline')}</p>

          <form onSubmit={submit} className="card space-y-3 p-6">
            {mode === 'signUp' && (
              <input
                className="field"
                placeholder={t('yourName')}
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}

            <input
              className="field"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="email"
              placeholder={t('email')}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />

            <input
              className="field"
              type="password"
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              placeholder={mode === 'signUp' ? `${t('password')} · ${t('passwordHint')}` : t('password')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />

            <button type="submit" disabled={submitting} className="btn btn-primary w-full">
              {mode === 'signIn' ? <LogIn size={18} /> : <UserPlus size={18} />}
              {mode === 'signIn'
                ? submitting
                  ? t('signingIn')
                  : t('signIn')
                : submitting
                  ? t('creatingAccount')
                  : t('createAccount')}
            </button>

            <div className="empty:hidden">
              <FeedbackMessage feedback={feedback.feedback} />
            </div>

            <p className="pt-2 text-center text-sm text-slate-500">
              {mode === 'signIn' ? t('newToBolu') : t('alreadyHaveAccount')}{' '}
              <button
                type="button"
                onClick={switchMode}
                className="font-semibold text-emerald-700"
              >
                {mode === 'signIn' ? t('createAccount') : t('signIn')}
              </button>
            </p>
          </form>

          <p className="mt-4 flex justify-center gap-4 text-sm text-emerald-50">
            <Link href="/help" className="underline-offset-2 hover:underline">
              {t('howToUse')}
            </Link>
            <Link href="/privacy" className="underline-offset-2 hover:underline">
              {t('privacyPolicy')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
