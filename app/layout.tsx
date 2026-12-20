// Root layout: wraps EVERY page. Sets the HTML shell and global CSS.
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SupplementAI",
  description: "Roofing supplement documentation in minutes, not hours.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
