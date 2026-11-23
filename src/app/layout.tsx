import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Project Resilience",
  description: "A caregiver support prototype for the Kiroween 2026 hackathon.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
