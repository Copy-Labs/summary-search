import type { Metadata } from "next";
import { Geist, Geist_Mono, Open_Sans } from "next/font/google";
import "./globals.css";
import "@radix-ui/themes/styles.css";
import ErrorBoundary from "@/components/ErrorBoundary";
import {Theme} from "@radix-ui/themes";
import {ThemeProvider} from "@/components/theme-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const openSans = Open_Sans({
  variable: "--font-open-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Summary Search - AI-Powered Web Search",
  description: "Search the web with AI-generated summaries. Powered by Exa API for search and Cohere AI for intelligent content analysis and summarization.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${openSans.variable} ${geistMono.variable} antialiased`}
      >
      <ThemeProvider>
        <Theme accentColor="crimson" grayColor="sand" radius="large" scaling="95%">
          <ErrorBoundary>
            {children}
          </ErrorBoundary>
        </Theme>
      </ThemeProvider>
      </body>
    </html>
  );
}
