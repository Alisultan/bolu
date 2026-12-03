'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language } from '../i18n/translations';

// Public page: App Store and Google Play require a privacy policy link.
const policy: Record<Language, { title: string; updated: string; sections: [string, string][] }> = {
  en: {
    title: 'Privacy policy',
    updated: 'Last updated: 3 December 2026',
    sections: [
      ['What Bolu is', 'Bolu helps friends and family split shared expenses and see who owes whom.'],
      [
        'What we store',
        'Your name, email address and a securely hashed password. The groups you create or join, and the expenses, notes, comments, receipt photos and payments that you and your group members add. Your chosen language and currency.',
      ],
      [
        'How it is used',
        'Only to run the app: to sign you in, show your groups and calculate balances. Group members can see the expenses, comments and receipt photos in groups they belong to. We do not sell your data, show ads, or use tracking or analytics tools.',
      ],
      [
        'Other services',
        'Exchange rates are downloaded from ExchangeRate-API (open.er-api.com); no personal data is sent to it. The app and its database are hosted by our hosting providers, who process data only on our behalf.',
      ],
      [
        'Deleting your data',
        'You can delete your account at any time in the app (Account → Delete account). Your email and password are erased immediately. Your name stays in groups where you took part in expenses, so other members’ balances remain correct. Deleting a group removes all its expenses, comments and photos.',
      ],
      ['Contact', 'For questions about your data, contact the developer through the app’s store listing.'],
    ],
  },
  ru: {
    title: 'Политика конфиденциальности',
    updated: 'Обновлено: 3 декабря 2026',
    sections: [
      ['Что такое Bolu', 'Bolu помогает друзьям и семье делить общие расходы и видеть, кто кому должен.'],
      [
        'Что мы храним',
        'Ваше имя, email и надёжно захэшированный пароль. Группы, которые вы создали или в которые вступили, а также расходы, заметки, комментарии, фото чеков и платежи, которые добавляете вы и участники групп. Выбранные язык и валюту.',
      ],
      [
        'Как это используется',
        'Только для работы приложения: чтобы вы могли войти, видеть свои группы и балансы. Участники группы видят расходы, комментарии и фото чеков в своих группах. Мы не продаём данные, не показываем рекламу и не используем трекинг или аналитику.',
      ],
      [
        'Другие сервисы',
        'Курсы валют загружаются с ExchangeRate-API (open.er-api.com); личные данные туда не передаются. Приложение и база данных размещены у хостинг-провайдеров, которые обрабатывают данные только по нашему поручению.',
      ],
      [
        'Удаление данных',
        'Аккаунт можно удалить в приложении в любой момент (Аккаунт → Удалить аккаунт). Email и пароль удаляются сразу. Имя остаётся в группах, где вы участвовали в расходах, чтобы балансы других участников были верными. При удалении группы удаляются все её расходы, комментарии и фото.',
      ],
      ['Контакты', 'По вопросам о данных свяжитесь с разработчиком через страницу приложения в магазине.'],
    ],
  },
  kz: {
    title: 'Құпиялылық саясаты',
    updated: 'Жаңартылды: 2026 жылғы 3 желтоқсан',
    sections: [
      ['Bolu деген не', 'Bolu достар мен отбасыға ортақ шығындарды бөлуге және кім кімге қарыз екенін көруге көмектеседі.'],
      [
        'Не сақталады',
        'Атыңыз, email және қауіпсіз хэштелген құпиясөз. Сіз құрған не қосылған топтар, сондай-ақ сіз бен топ мүшелері қосқан шығындар, жазбалар, пікірлер, чек суреттері мен төлемдер. Таңдалған тіл мен валюта.',
      ],
      [
        'Қалай қолданылады',
        'Тек қолданбаның жұмысы үшін: кіру, топтарды және баланстарды көрсету. Топ мүшелері өз топтарындағы шығындарды, пікірлерді және чек суреттерін көреді. Деректер сатылмайды, жарнама мен бақылау құралдары қолданылмайды.',
      ],
      [
        'Басқа қызметтер',
        'Валюта бағамдары ExchangeRate-API (open.er-api.com) арқылы алынады; оған жеке деректер жіберілмейді. Қолданба мен дерекқор хостинг-провайдерлерде орналасқан.',
      ],
      [
        'Деректерді өшіру',
        'Аккаунтты қолданбада кез келген уақытта өшіруге болады (Аккаунт → Аккаунтты өшіру). Email мен құпиясөз бірден өшіріледі. Басқалардың балансы дұрыс болуы үшін шығындарға қатысқан топтарда атыңыз қалады.',
      ],
      ['Байланыс', 'Деректер бойынша сұрақтарыңыз болса, дүкендегі қолданба беті арқылы әзірлеушіге хабарласыңыз.'],
    ],
  },
};

export default function PrivacyPage() {
  const { language, t } = useLanguage();
  const content = policy[language];

  return (
    <div className="min-h-screen">
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/70 bg-[#f4f5f7]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4">
          <Link
            href="/"
            className="-ml-2 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-900/5"
          >
            <ChevronLeft size={20} />
            Bolu
          </Link>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-2xl px-4 pt-6 pb-12">
        <h1 className="text-3xl font-bold tracking-tight">{content.title || t('privacyPolicy')}</h1>
        <p className="mt-1 mb-6 text-sm text-slate-500">{content.updated}</p>

        <div className="card space-y-5">
          {content.sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="mb-1 font-semibold">{heading}</h2>
              <p className="text-sm leading-relaxed text-slate-600">{body}</p>
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
