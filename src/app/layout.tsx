import type { Metadata, Viewport } from 'next';
import React from 'react';
import NavHistory from '@/components/site/NavHistory';
import NfcCursor from '@/components/site/NfcCursor';
import { siteUrl } from '@/lib/site-url';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: 'Submit Your Card Details | Velox Connect',
  description: 'Enter your details to request a custom Velox Connect NFC business card.',
  applicationName: 'Velox Card Request',
  appleWebApp: { title: 'Velox Request' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#09090b',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        {children}
        <NavHistory />
        <NfcCursor />
      </body>
    </html>
  );
}
