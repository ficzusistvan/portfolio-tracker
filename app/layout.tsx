import type { Metadata } from "next";
import { Suspense } from "react";
import { AppNav } from "@/src/components/AppNav";
import { BrowserNotifyPoller } from "@/src/components/BrowserNotifyPoller";
import { GoogleSessionBanner } from "@/src/components/GoogleSessionBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Portfolio Rebalancer",
  description:
    "Deposit-only portfolio rebalancing for long-term buy-and-hold investors.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex min-h-full flex-col bg-[var(--background)] text-[var(--foreground)]">
        <AppNav />
        <Suspense fallback={null}>
          <GoogleSessionBanner />
        </Suspense>
        <BrowserNotifyPoller />
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-5 sm:py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
