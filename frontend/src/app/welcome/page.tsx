'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Coins,
  Languages,
  Receipt,
  Repeat,
  Smartphone,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language } from '../i18n/translations';
import { getToken } from '../lib/api';

type Copy = {
  headline: string;
  sub: string;
  start: string;
  signIn: string;
  openApp: string;
  howTo: string;
  featuresTitle: string;
  features: [LucideIcon, string, string][];
  stepsTitle: string;
  steps: string[];
  getApp: string;
  getAppText: string;
  madeBy: string;
};

const copy: Record<Language, Copy> = {
  en: {
    headline: 'Split expenses with family and friends',
    sub: 'Trips, rent, dinners: add who paid and who it was for, and Bolu shows who owes whom, in your own currency.',
    start: 'Create a free account',
    signIn: 'Sign in',
    openApp: 'Open my groups',
    howTo: 'How to use Bolu',
    featuresTitle: 'Everything for shared money',
    features: [
      [Users, 'Groups and invites', 'Invite people with a link or a code. Add friends by name even before they join.'],
      [Receipt, 'Flexible splits', 'Split equally, by exact amounts or percentages, between exactly the people involved.'],
      [Coins, 'Any currency', 'Pay in euros, see your debts in tenge. Everyone picks their own currency at today’s rate.'],
      [ArrowLeftRight, 'Settle up simply', 'Simplify debts so the group needs the fewest payments. Record full or partial payments.'],
      [Repeat, 'Recurring expenses', 'Rent and subscriptions repeat every week or month automatically.'],
      [Languages, 'Қазақша · Русский · English', 'The whole app works in three languages. Receipt photos, notes and comments included.'],
    ],
    stepsTitle: 'Start in a minute',
    steps: ['Create an account', 'Create a group and invite your people', 'Add expenses: Bolu does the math'],
    getApp: 'On your phone',
    getAppText: 'Use Bolu right here in the browser, or add it to your home screen. iPhone and Android apps are on the way to the App Store and Google Play.',
    madeBy: 'Made by Alissultan Abdirov',
  },
  ru: {
    headline: 'Делите расходы с семьёй и друзьями',
    sub: 'Поездки, аренда, ужины: добавьте, кто заплатил и за кого, а Bolu покажет, кто кому должен, в вашей валюте.',
    start: 'Создать бесплатный аккаунт',
    signIn: 'Войти',
    openApp: 'Открыть мои группы',
    howTo: 'Как пользоваться',
    featuresTitle: 'Всё для общих денег',
    features: [
      [Users, 'Группы и приглашения', 'Приглашайте по ссылке или коду. Добавляйте друзей по имени ещё до того, как они присоединятся.'],
      [Receipt, 'Гибкое деление', 'Поровну, точными суммами или процентами, только между теми, кого это касается.'],
      [Coins, 'Любая валюта', 'Платите в евро, видите долги в тенге. Каждый выбирает свою валюту по сегодняшнему курсу.'],
      [ArrowLeftRight, 'Простой расчёт', 'Упрощение долгов — минимум переводов. Полные и частичные погашения.'],
      [Repeat, 'Повторяющиеся расходы', 'Аренда и подписки повторяются каждую неделю или месяц автоматически.'],
      [Languages, 'Қазақша · Русский · English', 'Всё приложение на трёх языках. Фото чеков, заметки и комментарии.'],
    ],
    stepsTitle: 'Начните за минуту',
    steps: ['Создайте аккаунт', 'Создайте группу и пригласите своих', 'Добавляйте расходы — Bolu всё посчитает'],
    getApp: 'На телефоне',
    getAppText: 'Пользуйтесь Bolu прямо в браузере или добавьте его на главный экран. Приложения для iPhone и Android скоро появятся в App Store и Google Play.',
    madeBy: 'Автор — Alissultan Abdirov',
  },
  kz: {
    headline: 'Шығындарды отбасы және достармен бөлісіңіз',
    sub: 'Сапарлар, жалдау, кешкі ас: кім төлегенін және кім үшін екенін қосыңыз, Bolu кім кімге қарыз екенін өз валютаңызда көрсетеді.',
    start: 'Тегін аккаунт ашу',
    signIn: 'Кіру',
    openApp: 'Топтарымды ашу',
    howTo: 'Қалай қолдану керек',
    featuresTitle: 'Ортақ ақшаға керектінің бәрі',
    features: [
      [Users, 'Топтар мен шақырулар', 'Сілтеме не код арқылы шақырыңыз. Достарды олар қосылмай тұрып-ақ атымен қосыңыз.'],
      [Receipt, 'Икемді бөлу', 'Тең, нақты сомамен не пайызбен, тек қатысқан адамдар арасында.'],
      [Coins, 'Кез келген валюта', 'Еуромен төлеп, қарызды теңгемен көріңіз. Әркім өз валютасын бүгінгі бағаммен таңдайды.'],
      [ArrowLeftRight, 'Оңай есептесу', 'Қарыздарды жеңілдету — ең аз аударым. Толық және жартылай өтеу.'],
      [Repeat, 'Қайталанатын шығындар', 'Жалдау мен жазылымдар апта не ай сайын автоматты қайталанады.'],
      [Languages, 'Қазақша · Русский · English', 'Қолданба толығымен үш тілде. Чек суреттері, жазбалар мен пікірлер.'],
    ],
    stepsTitle: 'Бір минутта бастаңыз',
    steps: ['Аккаунт ашыңыз', 'Топ құрып, адамдарыңызды шақырыңыз', 'Шығындарды қосыңыз — Bolu бәрін есептейді'],
    getApp: 'Телефонда',
    getAppText: 'Bolu-ны браузерде қолданыңыз немесе басты экранға қосыңыз. iPhone мен Android қолданбалары жақында App Store мен Google Play-де шығады.',
    madeBy: 'Авторы — Alissultan Abdirov',
  },
};

export default function WelcomePage() {
  const { language } = useLanguage();
  const text = copy[language];
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    window.setTimeout(() => setSignedIn(getToken() !== null), 0);
  }, []);

  return (
    <div className="min-h-screen">
      <header className="safe-top bg-gradient-to-br from-emerald-600 to-teal-700 text-white">
        <div className="mx-auto max-w-5xl px-5 pt-4 pb-16 sm:px-8 sm:pt-6 sm:pb-24">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Wallet size={20} />
              </span>
              <span className="text-lg font-bold tracking-tight">Bolu</span>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/help"
                className="hidden rounded-full px-3 py-1.5 text-sm font-medium text-emerald-50 hover:bg-white/10 sm:inline-flex"
              >
                {text.howTo}
              </Link>
              <div className="rounded-full bg-white/90">
                <LanguageSwitcher />
              </div>
            </div>
          </div>

          <div className="mt-12 max-w-2xl sm:mt-20">
            <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-6xl">
              {text.headline}
            </h1>
            <p className="mt-4 text-lg text-emerald-50 sm:text-xl">{text.sub}</p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {signedIn ? (
                <Link href="/" className="btn bg-white text-emerald-800 shadow-lg hover:bg-emerald-50">
                  {text.openApp}
                </Link>
              ) : (
                <>
                  <Link
                    href="/login?mode=signup"
                    className="btn bg-white text-emerald-800 shadow-lg hover:bg-emerald-50"
                  >
                    {text.start}
                  </Link>
                  <Link href="/login" className="btn bg-white/10 text-white ring-1 ring-white/30 hover:bg-white/20">
                    {text.signIn}
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-5xl px-4 pb-12 sm:px-8">
        <section className="-mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {text.features.map(([Icon, title, body]) => (
            <div key={title} className="card">
              <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                <Icon size={22} />
              </span>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </section>

        <section className="mt-12">
          <h2 className="mb-4 text-2xl font-bold tracking-tight">{text.stepsTitle}</h2>
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {text.steps.map((step, index) => (
              <li key={step} className="card flex items-center gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-lg font-bold text-white">
                  {index + 1}
                </span>
                <span className="font-medium">{step}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="card mt-12 flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
            <Smartphone size={24} />
          </span>
          <div className="flex-1">
            <h2 className="font-semibold">{text.getApp}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{text.getAppText}</p>
          </div>
          <Link href="/help" className="btn btn-secondary shrink-0">
            <BookOpen size={18} />
            {text.howTo}
          </Link>
        </section>

        <footer className="mt-12 flex flex-col items-center gap-2 text-sm text-slate-500 sm:flex-row sm:justify-between">
          <span>© 2026 Bolu · {text.madeBy}</span>
          <span className="flex gap-4">
            <Link href="/help" className="hover:text-slate-800">
              {text.howTo}
            </Link>
            <Link href="/privacy" className="hover:text-slate-800">
              Privacy
            </Link>
          </span>
        </footer>
      </main>
    </div>
  );
}
