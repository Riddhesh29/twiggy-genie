import type { Metadata } from "next";
import "./globals.css";
import { DiningFooter } from "@/components/DiningFooter";

export const metadata: Metadata = {
  title: "Twiggy Genie — AI Food Ordering & MCP Commerce",
  description:
    "Polished multi-turn food ordering assistant powered by the Twiggy Commerce API and remote MCP server."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* The App Router root layout includes this font stylesheet on every route. */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- Root layout applies it app-wide. */}
        <link
          href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&family=Syne:wght@500;600;700;800&family=Spline+Sans+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-tg-surface font-body text-tg-on-surface antialiased selection:bg-tg-primary-soft selection:text-tg-on-primary-soft">
        {children}
        <DiningFooter />
      </body>
    </html>
  );
}
