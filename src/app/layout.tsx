import type { Metadata } from "next";
import { Figtree, Fraunces } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";

// Fonts are self-hosted at build time (no request to Google when a person opens the app).
// Figtree is the text font everywhere. Fraunces italic is for the "Thistled Hearth" wordmark only.
// Chosen by Yash, Nishita and Suchith on 2026-11-27.
const figtree = Figtree({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-figtree",
});
const fraunces = Fraunces({
  subsets: ["latin"],
  style: "italic",
  weight: "600",
  display: "swap",
  variable: "--font-fraunces",
});
export const metadata: Metadata = {
  title: "Thistled Hearth",
  description: "A caregiver support prototype for the Kiroween 2026 hackathon.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${figtree.variable} ${fraunces.variable}`}
    >
      <body className="min-h-full">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
