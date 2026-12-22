# Publishing Bolu to the App Store and Google Play

Everything here is ready except the steps that need your own accounts.

## Before you start

- The backend must be online (see `DEPLOYMENT.md`) and the app built against it:

  ```bash
  cd frontend
  NEXT_PUBLIC_API_URL=https://your-backend.onrender.com \
  NEXT_PUBLIC_SITE_URL=https://your-site.vercel.app \
  npm run build:mobile
  ```

- Privacy policy URL for both stores: `https://your-site.vercel.app/privacy`
- App id / bundle id: `kz.bolu.app` (`frontend/capacitor.config.ts`). It can't be
  changed after the first upload, so change it now if you want another one.
- Version: set `versionName`/`versionCode` in `frontend/android/app/build.gradle`
  and Version/Build in Xcode before each upload.
- Render's free server sleeps after 15 minutes idle; the first request after that
  takes about a minute. Before a public launch, consider Render's paid plan (or
  another always-on host) so reviewers and users don't hit that wait.

## Google Play ($25 once)

1. Create a developer account at play.google.com/console.
2. In Android Studio (`npx cap open android`): Build → Generate Signed App Bundle →
   create an upload key (keep the `.jks` file and passwords safe, outside the repo).
3. Create the app in Play Console, upload the `.aab` to Internal testing first.
4. Fill in the store listing (texts below), screenshots (phone, at least 2),
   icon `frontend/assets/icon-only.png` (512×512 export), feature graphic 1024×500.
5. Data safety form: collects name, email, user content (expenses, photos,
   comments); not shared with third parties; encrypted in transit; users can
   delete their account in the app (Account → Delete account).
6. Content rating questionnaire: finance/utility, no user-to-user public content.

## App Store ($99 / year)

1. Enroll at developer.apple.com, then create the app in App Store Connect with
   bundle id `kz.bolu.app`.
2. `npx cap open ios`, select your team under Signing & Capabilities, set the
   version, then Product → Archive → Distribute → App Store Connect.
3. Test with TestFlight, then submit for review with the listing texts below,
   screenshots (6.9" and 6.5" iPhone), privacy policy URL, and the privacy
   "nutrition label": Contact info (name, email) and User content, linked to
   the user, not used for tracking.
4. Review notes: give Apple a demo account (email + password) with a sample
   group, because the app requires sign-in.

## Store listing texts

**Name:** Bolu: Split Expenses

**Subtitle / short description**
- EN: Split bills with family & friends
- RU: Делите расходы с друзьями и семьёй
- KZ: Шығындарды достармен бөлісіңіз

**Description (EN)**

Bolu makes shared money simple. Add what you paid, choose who it was for, and
Bolu shows who owes whom.

- Split equally, by exact amounts or by percentages, between any people
- Every expense in its own currency: everyone sees their balances in the
  currency they choose, at today's exchange rate
- Simplify debts: the fewest payments to settle up
- Recurring expenses for rent and subscriptions
- Receipt photos, notes and comments on expenses
- Invite people with a link or a code; works in English, Russian and Kazakh
- Export your group's expenses to CSV

**Описание (RU)**

Bolu упрощает общие расходы. Добавьте, сколько заплатили и за кого, и Bolu
покажет, кто кому должен.

- Делите поровну, точными суммами или процентами между любыми людьми
- Каждый расход в своей валюте: каждый видит свой баланс в выбранной валюте
  по сегодняшнему курсу
- Упрощение долгов: минимум переводов, чтобы рассчитаться
- Повторяющиеся расходы для аренды и подписок
- Фото чеков, заметки и комментарии
- Приглашение по ссылке или коду; английский, русский и казахский
- Экспорт расходов группы в CSV

**Сипаттама (KZ)**

Bolu ортақ шығындарды жеңілдетеді. Кім қанша төлегенін және кім үшін екенін
қосыңыз, Bolu кім кімге қарыз екенін көрсетеді.

- Тең, нақты сомамен немесе пайызбен бөлу
- Әр шығын өз валютасында: әркім өз балансын таңдаған валютасында бүгінгі
  бағаммен көреді
- Қарыздарды жеңілдету: есептесу үшін ең аз аударым
- Жалдау мен жазылымдарға арналған қайталанатын шығындар
- Чек суреттері, жазбалар мен пікірлер
- Сілтеме немесе код арқылы шақыру; ағылшын, орыс және қазақ тілдері
- Топ шығындарын CSV-ге экспорттау

**Keywords (App Store):** split,bills,expenses,shared costs,group,trip,
roommates,debts,currency,tenge

**Category:** Finance
