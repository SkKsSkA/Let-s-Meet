import type { Metadata, Viewport } from "next";
import "./globals.css";
import { LocaleProvider } from "@/components/LocaleProvider";
import { getLocale, serverMessages } from "@/lib/i18n/server";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { SiteHeader } from "@/components/SiteHeader";

export function generateMetadata(): Metadata {
  return {
    title: { default: "Let's meet!", template: "%s · Let's meet!" },
    description: serverMessages()("siteDescription"),
    applicationName: "Let's meet!",
    appleWebApp: { capable: true, title: "Let's meet!", statusBarStyle: "default" },
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: "#2A1A78",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = getLocale();
  return (
    <html lang={locale}>
      <head>
        <link rel="preload" href="/fonts/Montserrat-Variable.woff2" as="font" type="font/woff2" crossOrigin="" />
      </head>
      <body>
        <LocaleProvider locale={locale}>
          {/* Шапка одна на весь сайт: при переходах остаётся на месте, меняется только содержимое */}
          <SiteHeader />
          {children}
        </LocaleProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
