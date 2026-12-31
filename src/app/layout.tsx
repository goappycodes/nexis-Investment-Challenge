import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { GlobalProgress } from "@/components/GlobalProgress";
import { AppProvider } from "@/components/providers/app";
import { ServiceWorker } from "@/components/providers/pwa";
import { SnackbarProvider } from "@/components/providers/snackbar";
import { BOOT_SCRIPT, THEME_COLORS } from "@/lib/theme";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fraunces",
  axes: ["opsz", "SOFT"],
});

export const metadata: Metadata = {
  title: { default: "OUTCLASS · ₹1 Crore Challenge | NEXIS", template: "%s · OUTCLASS | NEXIS" },
  description:
    "NEXIS School of Business OUTCLASS project: build a ₹1 crore virtual portfolio across Indian equities, mutual funds, gold, silver and MCX commodities on live prices.",
  applicationName: "OUTCLASS",
  icons: { icon: "/brand/nexis-icon.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "OUTCLASS", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLORS.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLORS.dark },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The boot script may add `dark` to <html> before hydration, hence suppressHydrationWarning.
    <html lang="en-IN" className={`${inter.variable} ${fraunces.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <ServiceWorker />
        <SnackbarProvider>
          <AppProvider>
            <GlobalProgress />
            {children}
          </AppProvider>
        </SnackbarProvider>
      </body>
    </html>
  );
}
