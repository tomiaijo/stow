import type { Metadata } from "next";
import { Geist_Mono, Public_Sans } from "next/font/google";
import { appBranding } from "@stow/shared";

import { AuthSessionSync } from "@/components/auth-session-sync";

import "./globals.css";

const publicSans = Public_Sans({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-public-sans",
});

const geistMono = Geist_Mono({
  display: "swap",
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: appBranding.productName,
    template: `%s | ${appBranding.productName}`,
  },
  description: appBranding.productDescription,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${publicSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-dvh flex-col">
        <AuthSessionSync />
        {children}
      </body>
    </html>
  );
}
