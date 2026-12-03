import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "./components/AuthProvider";
import { CurrencyProvider } from "./components/CurrencyProvider";
import { NativeBridge } from "./components/NativeBridge";
import { LanguageProvider } from "./i18n/LanguageProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Bolu: Split expenses with family and friends",
  description:
    "Split trips, rent and dinners with family and friends. Every person sees their balances in their own currency. Kazakh, Russian and English.",
  applicationName: "Bolu",
  appleWebApp: { capable: true, title: "Bolu", statusBarStyle: "default" },
  openGraph: {
    title: "Bolu: Split expenses with family and friends",
    description: "Who paid, who owes whom, in any currency. Free, in Kazakh, Russian and English.",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the app draw under the iPhone notch; globals.css pads with safe-area insets.
  viewportFit: "cover",
  themeColor: "#f3f4f6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NativeBridge />
        <LanguageProvider>
          <AuthProvider>
            <CurrencyProvider>{children}</CurrencyProvider>
          </AuthProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
