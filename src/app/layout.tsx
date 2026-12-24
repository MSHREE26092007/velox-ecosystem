import type { Metadata, Viewport } from 'next';
import React from 'react';
import NavHistory from '@/components/site/NavHistory';
import NfcCursor from '@/components/site/NfcCursor';
import { siteUrl } from '@/lib/site-url';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: 'Velox Connect | SHREE GROUPS',
  description: 'Smart NFC Business Identity, Reverse Catalog Drop & Velox Pay POS',
  applicationName: 'Velox Connect',
  appleWebApp: { title: 'Velox' },
  openGraph: {
    type: 'website',
    siteName: 'Velox Connect',
    title: 'Velox Connect: the NFC business card for founders and business owners',
    description: 'One tap shares your details, catalog and payment options.',
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Velox Connect' }],
  },
  twitter: { card: 'summary_large_image' },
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
