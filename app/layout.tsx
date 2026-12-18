import type { Metadata } from 'next';
import { Outfit, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const outfit = Outfit({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-outfit',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'latin-ext'],
  weight: ['500', '600', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Uzay Hainleri',
  description:
    'Arkadaşlarınızla gerçek zamanlı oynayabileceğiniz çok oyunculu Türkçe sosyal çıkarım oyunu.',
  openGraph: {
    title: 'Uzay Hainleri',
    description:
      'Arkadaşlarınızla gerçek zamanlı oynayabileceğiniz çok oyunculu Türkçe sosyal çıkarım oyunu.',
    type: 'website',
    locale: 'tr_TR',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Uzay Hainleri',
    description:
      'Arkadaşlarınızla gerçek zamanlı oynayabileceğiniz çok oyunculu Türkçe sosyal çıkarım oyunu.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="tr"
      className={`${outfit.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-[#060A13] text-slate-100 font-sans antialiased selection:bg-cyan-500/30 selection:text-cyan-100 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
