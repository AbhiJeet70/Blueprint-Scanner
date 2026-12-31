import type { Metadata, Viewport } from "next";
import { DM_Mono, DM_Serif_Display } from "next/font/google";
import { SITE } from "@/lib/site";
import "./globals.css";

const serif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--serif" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--mono" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "PartsScribe",
  description: "Turn a scanned manual page into a parts list for Excel, and ask the manuals about any part.",
  openGraph: { type: "website", siteName: "PartsScribe" },
  twitter: { card: "summary_large_image" },
  // Shows Google Search Console that this site is ours. It is public, not a key.
  verification: { google: "HgQfnxNj1_7ioIOHAJBJ4wBkPTolO91VdTd_Vw822Ys" },
};
export const viewport: Viewport = { themeColor: "#0a1019" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
