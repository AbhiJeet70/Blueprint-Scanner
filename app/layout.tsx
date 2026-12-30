import type { Metadata, Viewport } from "next";
import { Archivo, B612_Mono } from "next/font/google";
import "./globals.css";

const sans = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--sans" });
// Drawn for aircraft screens, so 0 and O or 1 and l are easy to tell apart.
const mono = B612_Mono({ subsets: ["latin"], weight: "400", variable: "--mono" });

export const metadata: Metadata = {
  title: "Blueprint Scanner",
  description: "Turn the tables in a drawing, scan or photo into rows you can check and download.",
};
export const viewport: Viewport = { themeColor: "#0c2747" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
