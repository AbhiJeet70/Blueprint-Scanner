import type { Metadata, Viewport } from "next";
import { DM_Mono, DM_Serif_Display } from "next/font/google";
import "./globals.css";

const serif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--serif" });
const mono = DM_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--mono" });

export const metadata: Metadata = {
  title: "Blueprint Scanner",
  description: "Turn the tables in a drawing, scan or photo into rows you can check and download.",
};
export const viewport: Viewport = { themeColor: "#0a1019" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
