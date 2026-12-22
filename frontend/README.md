# Bolu frontend

The website and the iPhone/Android app screens (Next.js 16 + React 19 + Tailwind CSS 4,
packaged for phones with Capacitor). See the [main README](../README.md),
[MOBILE.md](../MOBILE.md) for the phone apps, and [DEPLOYMENT.md](../DEPLOYMENT.md) for hosting.

```bash
npm install
npm run dev            # website at http://localhost:3000
npm run build:mobile   # static build copied into ios/ and android/
```

Set `NEXT_PUBLIC_API_URL` to the server address (defaults to http://127.0.0.1:8000) and, for
app builds, `NEXT_PUBLIC_SITE_URL` to the public website address used in invite links.
