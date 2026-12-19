import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";

import { Toaster } from "sonner";

import { ServiceWorkerRegistrar } from "@/components/app/service-worker-registrar";
import { ThemeProvider } from "@/components/providers/theme-provider";

import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "FINORA AI — Your Money. Your Intelligence.", template: "%s · FINORA AI" },
  description:
    "FINORA AI adalah pengelola keuangan pribadi berbasis AI: pindai struk, catat transaksi, pantau anggaran, dan tanyakan kondisi keuanganmu.",
  applicationName: "FINORA AI",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "FINORA AI", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: [{ url: "/icon.svg" }] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#060b13" },
    { media: "(prefers-color-scheme: light)", color: "#f5f7fb" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="antialiased">
        <ThemeProvider>{children}</ThemeProvider>
        <ServiceWorkerRegistrar />
        <Toaster
          position="top-center"
          richColors
          toastOptions={{
            style: {
              background: "var(--card)",
              color: "var(--fg)",
              border: "1px solid var(--border)",
            },
          }}
        />
      </body>
    </html>
  );
}
