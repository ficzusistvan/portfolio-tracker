import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { AppNav } from "@/src/components/AppNav";
import { BrowserNotifyPoller } from "@/src/components/BrowserNotifyPoller";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Portfolio Rebalancer",
  description:
    "Deposit-only portfolio rebalancing for long-term buy-and-hold investors.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <AppNav />
        <BrowserNotifyPoller />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
