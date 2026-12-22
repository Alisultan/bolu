# Bolu: split expenses with family and friends

**Bolu** is a free app for sharing costs. Add who paid and who it was for, and Bolu shows
who owes whom. Each person sees their balances **in their own currency** at today's exchange
rate. The app works in **Kazakh, Russian and English**.

Bolu runs as a **website** and as **iPhone and Android apps** built from the same code.

Created and developed by **Alissultan Abdirov**.

*Bolu (Kazakh: «бөлу») means "to divide, to share".*

<p align="center">
  <img src="docs/screenshots/website.jpg" alt="Bolu website" width="520">
</p>
<p align="center">
  <img src="docs/screenshots/expenses.jpg" alt="Expenses in different currencies" width="200">
  <img src="docs/screenshots/members.jpg" alt="Who owes and who gets back" width="200">
  <img src="docs/screenshots/join.jpg" alt="Joining a group with an invite link" width="200">
  <img src="docs/screenshots/iphone-sign-in.jpg" alt="iPhone app" width="200">
</p>

## Features

- **Groups and invites**: invite people with a link or a 6-letter code. Add friends by name
  before they sign up; when they join, they pick their name and take over their expenses.
- **Flexible splits**: equal, exact amounts or percentages, between exactly the people involved.
- **Any currency**: every expense keeps its own currency (for example €20 for lunch in Prague).
  Each person chooses the currency they see everything in, converted at today's rate.
- **Settle up**: full or partial payments, in any currency. **Simplify debts** finds the fewest
  payments that settle the whole group.
- **Recurring expenses**: rent and subscriptions repeat every week or month automatically.
- **Receipt photos, notes and comments** on every expense.
- **Overview and analytics**: what you owe and are owed across all groups, who paid how much,
  spending by category, and a recent-activity feed.
- **Search** expenses and **export** a group to CSV.
- **Accounts**: email and password sign-in, change password, delete account.
- **Three languages**: Қазақша, Русский, English.
- **Help page** inside the app (`/help`) and a [user guide](docs/USER_GUIDE.md).

## How to use it

See the **[user guide](docs/USER_GUIDE.md)** (English and Russian), or open **How to use
Bolu** in the app (the **?** button on the home screen, or Settings in any group).

## Tech stack

| Part | Technology |
| --- | --- |
| Website and app screens | Next.js 16, React 19, Tailwind CSS 4 (`frontend/`) |
| iPhone and Android apps | Capacitor 9 wrapping the same screens (`frontend/ios`, `frontend/android`) |
| Server | Python, FastAPI, SQLAlchemy (`backend/`) |
| Database | PostgreSQL |
| Exchange rates | ExchangeRate-API (open.er-api.com), cached by the server |

## Project structure

```
backend/
  main.py          API: groups, members, expenses, balances, settlements, comments
  auth.py          accounts: password hashing and sign-in tokens
  currency.py      exchange rates and conversion
  models.py        database tables
  list_groups.py   prints groups and invite codes (for groups made before sign-in existed)
frontend/
  src/app/         screens: welcome, login, home, group tabs, join, account, help, privacy
  android/  ios/   native app projects (Capacitor)
  assets/          app icon and splash screen sources
docs/
  USER_GUIDE.md    how to use Bolu
DEPLOYMENT.md      putting the server and website online (Neon, Render, Vercel)
MOBILE.md          building and running the iPhone and Android apps
STORE.md           publishing to the App Store and Google Play
render.yaml        Render blueprint for the server
```

## Run it on your computer

You need Python 3.11, Node.js and PostgreSQL.

```bash
python3 -m venv venv && source venv/bin/activate
pip install -r requirements.txt
createdb bolu_db
uvicorn backend.main:app --reload
```

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. The database tables are created automatically on first start.

## Put it online

The website and server can run for free: database on Neon, server on Render (using
`render.yaml`), website on Vercel. Step by step: **[DEPLOYMENT.md](DEPLOYMENT.md)**.

## iPhone and Android apps

```bash
cd frontend
NEXT_PUBLIC_API_URL=https://your-server.onrender.com npm run build:mobile
npx cap open ios       # Xcode
npx cap open android   # Android Studio
```

Details, simulators and emulators: **[MOBILE.md](MOBILE.md)**. Publishing: **[STORE.md](STORE.md)**.

---

## Кратко по-русски

**Bolu** — бесплатное приложение для общих расходов: кто заплатил, за кого и кто кому должен.
Каждый видит свои долги в своей валюте по текущему курсу. Работает как сайт и как приложения
для iPhone и Android, на казахском, русском и английском.

Автор и разработчик — **Alissultan Abdirov**.

Как пользоваться — **[инструкция](docs/USER_GUIDE.md#русский)**.
