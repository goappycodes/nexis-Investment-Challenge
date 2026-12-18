import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Nav } from "@/components/Nav";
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
  title: "1 Crore Investment Challenge",
  description: "Virtual ₹1 crore portfolios on live Indian market prices: equities, mutual funds, gold, silver and MCX commodities.",
};

export const viewport: Viewport = {
  themeColor: "#059669",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900">
        <Nav />
        <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:pb-10">{children}</main>
        <div className="mx-auto max-w-6xl px-4 pb-24 text-center text-xs text-slate-400 sm:pb-8">
          Demo build · simulated prices are tagged <span className="font-semibold text-amber-600">SIM</span> ·
          mutual fund NAVs from AMFI via mfapi.in · all times IST
        </div>
      </body>
    </html>
  );
}
