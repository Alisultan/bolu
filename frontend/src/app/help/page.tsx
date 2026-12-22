'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  Coins,
  Rocket,
  Receipt,
  Smartphone,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';

import { LanguageSwitcher } from '../i18n/LanguageSwitcher';
import { useLanguage } from '../i18n/LanguageProvider';
import type { Language } from '../i18n/translations';

type Topic = { icon: LucideIcon; title: string; steps: string[] };
type Guide = { title: string; intro: string; topics: Topic[]; back: string; faqTitle: string; faq: [string, string][] };

// "How to use Bolu": the same guide is in docs/USER_GUIDE.md on GitHub.
const guides: Record<Language, Guide> = {
  en: {
    title: 'How to use Bolu',
    intro: 'Bolu keeps track of shared money: who paid, who it was for, and who owes whom. Here is everything you need, step by step.',
    back: 'Back',
    topics: [
      {
        icon: Rocket,
        title: 'Getting started',
        steps: [
          'Create an account with your name, email and a password (at least 6 characters).',
          'On the home screen, type a group name (for example “Trip to Almaty”) and tap Create Group.',
          'At the top of the home screen you see in total how much you are owed and how much you owe across all groups.',
        ],
      },
      {
        icon: Users,
        title: 'Adding people',
        steps: [
          'Open a group → Members. Type a name to add someone who doesn’t use Bolu yet, or their email if they already have an account.',
          'To invite people, open Settings in the group and share the invite link, or tell them the 6-letter invite code.',
          'When someone joins with the link, they can pick their name from the list. All expenses already added for that name become theirs.',
          '“Not joined yet” means the person was added by name and hasn’t signed up.',
        ],
      },
      {
        icon: Receipt,
        title: 'Adding an expense',
        steps: [
          'Open the group → Expenses. Enter what it was, the amount and its currency.',
          'Choose who paid and who it was for (“Split between”). Tap a person to include or leave them out.',
          'Split type: Equal splits evenly; Percentage and Exact let you enter each person’s part.',
          'Optional: change the date, make it repeat every week or month (rent, subscriptions), add a note or a receipt photo.',
          'Every expense shows “you lent” or “you borrowed” for you. Use Edit or Delete to change it, and Comments to discuss it.',
          'Use the search box to find an expense by name, note or payer.',
        ],
      },
      {
        icon: ArrowLeftRight,
        title: 'Settling up',
        steps: [
          'The Settlements tab shows who should pay whom.',
          'When someone pays back, tap Settle, choose the full or a partial amount, and confirm. It appears in the history.',
          'Simplify debts (Settings, on by default) reduces the number of payments: if A owes B and B owes C, A pays C directly.',
          'Analytics shows who paid how much, who owes and who gets back, and spending by category.',
        ],
      },
      {
        icon: Coins,
        title: 'Currencies',
        steps: [
          'Each expense keeps the currency it was paid in, for example 20 € for lunch in Prague.',
          'Choose your own currency in Account. All your balances are shown in it at today’s exchange rate.',
          'Friends can pick different currencies: each sees the same debts in their own money.',
          'You can record a payment in any currency; Bolu converts it.',
        ],
      },
      {
        icon: UserRound,
        title: 'Your account',
        steps: [
          'Tap the person icon on the home screen to open Account.',
          'There you can change your name and currency, change your password, sign out, read the privacy policy, or delete your account.',
          'Use ҚАЗ / РУС / ENG at the top of any screen to change the language.',
          'In group Settings you can rename the group, turn categories on, export all expenses to a CSV file, or delete the group.',
        ],
      },
      {
        icon: Smartphone,
        title: 'Website or app',
        steps: [
          'Bolu works the same in the browser and in the iPhone and Android apps, with the same account.',
          'iPhone (Safari): open the website, tap Share → Add to Home Screen to use it like an app.',
          'Android (Chrome): open the website, tap ⋮ → Install app (or Add to Home screen).',
        ],
      },
    ],
    faqTitle: 'Questions',
    faq: [
      ['Can I remove someone from a group?', 'Yes, in Members, as long as they aren’t part of any expense or payment yet. Delete or edit those first.'],
      ['Why is the first load sometimes slow?', 'The free server goes to sleep after 15 minutes without use and takes about a minute to wake up.'],
      ['Who can see my expenses?', 'Only the members of the group they belong to.'],
    ],
  },
  ru: {
    title: 'Как пользоваться Bolu',
    intro: 'Bolu ведёт учёт общих денег: кто заплатил, за кого и кто кому должен. Здесь всё по шагам.',
    back: 'Назад',
    topics: [
      {
        icon: Rocket,
        title: 'Начало',
        steps: [
          'Создайте аккаунт: имя, email и пароль (минимум 6 символов).',
          'На главном экране введите название группы (например, «Поездка в Алматы») и нажмите «Создать группу».',
          'Вверху главного экрана видно, сколько всего должны вам и сколько должны вы по всем группам.',
        ],
      },
      {
        icon: Users,
        title: 'Добавление людей',
        steps: [
          'Откройте группу → «Участники». Введите имя, чтобы добавить человека без аккаунта, или email, если у него уже есть аккаунт.',
          'Чтобы пригласить, откройте «Настройки» группы и отправьте ссылку-приглашение или 6-значный код.',
          'Когда человек входит по ссылке, он может выбрать своё имя из списка, и все расходы на это имя станут его.',
          '«Ещё не присоединился» значит, что человека добавили по имени и он ещё не зарегистрировался.',
        ],
      },
      {
        icon: Receipt,
        title: 'Добавление расхода',
        steps: [
          'Откройте группу → «Расходы». Введите, что это было, сумму и валюту.',
          'Выберите, кто заплатил и между кем делить («Разделить между»). Нажмите на человека, чтобы включить или исключить его.',
          'Тип деления: «Поровну» делит одинаково; «Процент» и «Точно» позволяют ввести долю каждого.',
          'По желанию: измените дату, сделайте повтор каждую неделю или месяц (аренда, подписки), добавьте заметку или фото чека.',
          'У каждого расхода видно «Вы одолжили» или «Вы заняли». «Изменить» и «Удалить» меняют расход, «Комментарии» — для обсуждения.',
          'Поиск находит расход по названию, заметке или плательщику.',
        ],
      },
      {
        icon: ArrowLeftRight,
        title: 'Расчёт',
        steps: [
          'Во вкладке «Погашения» видно, кто кому должен заплатить.',
          'Когда кто-то вернул деньги, нажмите «Погасить», выберите полную или частичную сумму и подтвердите. Платёж появится в истории.',
          '«Упрощать долги» (в настройках, включено) уменьшает число переводов: если А должен Б, а Б должен В, А платит В напрямую.',
          '«Аналитика» показывает, кто сколько заплатил, кто должен и кто получает, и расходы по категориям.',
        ],
      },
      {
        icon: Coins,
        title: 'Валюты',
        steps: [
          'Каждый расход хранится в той валюте, в которой заплатили, например 20 € за обед в Праге.',
          'Выберите свою валюту в «Аккаунте». Все ваши балансы показываются в ней по сегодняшнему курсу.',
          'У друзей могут быть разные валюты: каждый видит те же долги в своих деньгах.',
          'Платёж можно записать в любой валюте, Bolu пересчитает.',
        ],
      },
      {
        icon: UserRound,
        title: 'Ваш аккаунт',
        steps: [
          'Нажмите на значок человека на главном экране, чтобы открыть «Аккаунт».',
          'Там можно изменить имя и валюту, сменить пароль, выйти, прочитать политику конфиденциальности или удалить аккаунт.',
          'ҚАЗ / РУС / ENG вверху любого экрана меняют язык.',
          'В «Настройках» группы можно переименовать группу, включить категории, выгрузить расходы в CSV или удалить группу.',
        ],
      },
      {
        icon: Smartphone,
        title: 'Сайт или приложение',
        steps: [
          'Bolu одинаково работает в браузере и в приложениях для iPhone и Android, с тем же аккаунтом.',
          'iPhone (Safari): откройте сайт, нажмите «Поделиться» → «На экран Домой».',
          'Android (Chrome): откройте сайт, нажмите ⋮ → «Установить приложение» (или «Добавить на главный экран»).',
        ],
      },
    ],
    faqTitle: 'Вопросы',
    faq: [
      ['Можно удалить человека из группы?', 'Да, во вкладке «Участники», если он ещё не участвует ни в одном расходе или платеже. Сначала измените или удалите их.'],
      ['Почему первая загрузка иногда долгая?', 'Бесплатный сервер засыпает после 15 минут без запросов и просыпается примерно минуту.'],
      ['Кто видит мои расходы?', 'Только участники группы, к которой они относятся.'],
    ],
  },
  kz: {
    title: 'Bolu-ны қалай қолдану керек',
    intro: 'Bolu ортақ ақшаны есептейді: кім төледі, кім үшін және кім кімге қарыз. Барлығы қадам бойынша.',
    back: 'Артқа',
    topics: [
      {
        icon: Rocket,
        title: 'Бастау',
        steps: [
          'Аккаунт ашыңыз: аты, email және құпиясөз (кемінде 6 таңба).',
          'Басты экранда топ атауын жазып (мысалы, «Алматыға сапар»), «Топ құру» батырмасын басыңыз.',
          'Басты экранның жоғарғы жағында барлық топтар бойынша сізге қанша қарыз және сіздің қанша қарызыңыз бар екені көрінеді.',
        ],
      },
      {
        icon: Users,
        title: 'Адамдарды қосу',
        steps: [
          'Топты ашыңыз → «Қатысушылар». Аккаунты жоқ адамды атымен, ал аккаунты бар адамды email арқылы қосыңыз.',
          'Шақыру үшін топ «Баптауларын» ашып, шақыру сілтемесін немесе 6 таңбалы кодты жіберіңіз.',
          'Сілтеме арқылы кірген адам тізімнен өз атын таңдай алады, сонда сол атқа қосылған шығындар оған өтеді.',
          '«Әлі қосылмаған» — адам атымен қосылған, бірақ әлі тіркелмеген.',
        ],
      },
      {
        icon: Receipt,
        title: 'Шығын қосу',
        steps: [
          'Топты ашыңыз → «Шығындар». Не екенін, соманы және валютаны енгізіңіз.',
          'Кім төлегенін және кімдер арасында бөлінетінін таңдаңыз. Адамды қосу не алып тастау үшін оны басыңыз.',
          'Бөлу түрі: «Тең» бірдей бөледі; «Пайыз» және «Нақты» әркімнің үлесін енгізуге мүмкіндік береді.',
          'Қаласаңыз: күнін өзгертіңіз, апта не ай сайын қайталаңыз (жалдау, жазылымдар), жазба не чек суретін қосыңыз.',
          'Әр шығында «Сіз қарызға бердіңіз» не «Сіз қарыз алдыңыз» көрінеді. «Өзгерту», «Өшіру» және «Пікірлер» батырмалары бар.',
          'Іздеу шығынды атауы, жазбасы не төлеушісі бойынша табады.',
        ],
      },
      {
        icon: ArrowLeftRight,
        title: 'Есептесу',
        steps: [
          '«Өтеулер» бетінде кім кімге төлеуі керек екені көрінеді.',
          'Біреу қарызын қайтарса, «Өтеу» батырмасын басып, толық не жартылай соманы таңдап, растаңыз.',
          '«Қарыздарды жеңілдету» (баптауларда, қосулы) аударымдар санын азайтады.',
          '«Аналитика» кім қанша төлегенін, кім қарыз және кім алуы керек екенін көрсетеді.',
        ],
      },
      {
        icon: Coins,
        title: 'Валюталар',
        steps: [
          'Әр шығын төленген валютасында сақталады, мысалы Прагадағы түскі асқа 20 €.',
          '«Аккаунтта» өз валютаңызды таңдаңыз. Барлық балансыңыз сол валютада бүгінгі бағаммен көрсетіледі.',
          'Достардың валютасы әртүрлі болуы мүмкін: әркім сол қарыздарды өз ақшасында көреді.',
          'Төлемді кез келген валютада жазуға болады, Bolu өзі есептейді.',
        ],
      },
      {
        icon: UserRound,
        title: 'Аккаунтыңыз',
        steps: [
          'Басты экрандағы адам белгісін басып, «Аккаунтты» ашыңыз.',
          'Онда атыңызды, валютаңызды, құпиясөзді өзгертуге, шығуға, құпиялылық саясатын оқуға не аккаунтты өшіруге болады.',
          'Кез келген экранның жоғарғы жағындағы ҚАЗ / РУС / ENG тілді ауыстырады.',
          'Топ «Баптауларында» топ атауын өзгертуге, санаттарды қосуға, шығындарды CSV-ге жүктеуге не топты өшіруге болады.',
        ],
      },
      {
        icon: Smartphone,
        title: 'Сайт па, қолданба ма',
        steps: [
          'Bolu браузерде де, iPhone мен Android қолданбаларында да бірдей жұмыс істейді, бір аккаунтпен.',
          'iPhone (Safari): сайтты ашып, «Бөлісу» → «Басты экранға қосу».',
          'Android (Chrome): сайтты ашып, ⋮ → «Қолданбаны орнату».',
        ],
      },
    ],
    faqTitle: 'Сұрақтар',
    faq: [
      ['Адамды топтан шығаруға бола ма?', 'Иә, «Қатысушылар» бетінде, егер ол әлі ешбір шығынға не төлемге қатыспаса.'],
      ['Неге алғашқы жүктеу кейде баяу?', 'Тегін сервер 15 минут қолданылмаса ұйықтап қалады, оянуға шамамен бір минут керек.'],
      ['Шығындарымды кім көреді?', 'Тек сол топтың қатысушылары.'],
    ],
  },
};

export default function HelpPage() {
  const { language, t } = useLanguage();
  const guide = guides[language];
  const [open, setOpen] = useState<number | null>(0);

  return (
    <div className="min-h-screen">
      <header className="safe-top sticky top-0 z-30 border-b border-slate-200/70 bg-[#f4f5f7]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <button
            onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = '/'))}
            className="-ml-2 inline-flex items-center gap-1 rounded-xl px-2 py-2 text-sm font-medium text-slate-600 hover:bg-slate-900/5"
          >
            <ChevronLeft size={20} />
            {guide.back}
          </button>
          <LanguageSwitcher />
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-3xl px-4 pt-6 pb-12">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{guide.title}</h1>
        <p className="mt-2 mb-6 text-slate-600">{guide.intro}</p>

        <div className="space-y-3">
          {guide.topics.map((topic, index) => {
            const Icon = topic.icon;
            const isOpen = open === index;

            return (
              <section key={topic.title} className="card p-0 sm:p-0">
                <button
                  onClick={() => setOpen(isOpen ? null : index)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 p-5 text-left"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
                    <Icon size={20} />
                  </span>
                  <span className="flex-1 font-semibold">{topic.title}</span>
                  <ChevronDown
                    size={20}
                    className={`text-slate-400 transition ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen && (
                  <ol className="space-y-2 px-5 pb-5">
                    {topic.steps.map((step, stepIndex) => (
                      <li key={stepIndex} className="flex gap-3 text-sm leading-relaxed text-slate-700">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500">
                          {stepIndex + 1}
                        </span>
                        <span className="pt-0.5">{step}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
        </div>

        <h2 className="mt-8 mb-3 text-xl font-semibold">{guide.faqTitle}</h2>
        <div className="card space-y-4">
          {guide.faq.map(([question, answer]) => (
            <div key={question}>
              <p className="font-medium">{question}</p>
              <p className="mt-1 text-sm text-slate-600">{answer}</p>
            </div>
          ))}
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          <Link href="/privacy" className="underline">
            {t('privacyPolicy')}
          </Link>
        </p>
      </main>
    </div>
  );
}
