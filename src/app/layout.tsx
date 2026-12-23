import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Jofra Oracle — There's Always a Jofra Tweet for That",
  description:
    "Match live cricket news and chaotic match moments to Jofra Archer's eerily prophetic historical tweets using Supabase pgvector and Google Gemini.",
  openGraph: {
    title: "Jofra Oracle",
    description:
      "Match live cricket news and match moments to Jofra Archer's prophetic tweets.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
