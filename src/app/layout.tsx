import type { Metadata, Viewport } from "next";
import { Fraunces, Inter } from "next/font/google";
import { GlobalProgress } from "@/components/GlobalProgress";
import { AppProvider } from "@/components/providers/app";
import { SnackbarProvider } from "@/components/providers/snackbar";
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
  icons: { icon: "/brand/nexis-icon.png", apple: "/brand/nexis-icon.png" },
  appleWebApp: { capable: true, title: "OUTCLASS", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#fbfaf7",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${inter.variable} ${fraunces.variable} h-full`}>
      <body className="min-h-full">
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
