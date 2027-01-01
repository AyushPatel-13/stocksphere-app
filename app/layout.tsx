import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import ProfileGate from "@/components/ProfileGate";
import AuthReturn from "@/components/AuthReturn";
import BetaFooter from "@/components/BetaFooter";
import WebVitals from "@/components/Performance/WebVitals";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "StockSphere — Research, track and discuss markets",
    template: "%s · StockSphere",
  },
  description:
    "Live Indian and global market data, portfolio tracking, watchlists and an AI research assistant.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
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
      <body className="min-h-full bg-black text-white">
        <a href="#page-content" className="fixed left-3 top-3 z-[150] -translate-y-20 rounded-lg bg-emerald-300 p-3 text-black focus:translate-y-0">Skip to content</a>
        <Navbar />
        <AuthReturn />
        <ProfileGate />

        <div id="page-content" tabIndex={-1}>{children}</div>
        <BetaFooter />
        {process.env.NEXT_PUBLIC_PERFORMANCE_MONITORING === "true" && <WebVitals />}
      </body>
    </html>
  );
}
