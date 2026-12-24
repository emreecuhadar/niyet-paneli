import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Intent'ten dashboard",
  description: "Kullanıcının niyetinden, bileşen kataloğundan seçim yaparak dashboard üreten karar modeli demosu.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <head>
        <meta name="claude:search" content="Bir cümlelik kullanıcı niyetinden (intent) dashboard üreten generative UI demosu. Kullanıcı ne görmek istediğini yazar; kural tabanlı karar modeli bileşen kataloğundan grafik, KPI kartı ve tablo seçer, JSON spec üretir ve bunu iki farklı bileşen kütüphanesiyle çizer. Beyaz zemin, siyah mürekkep ve tek bir sarı vurgu ile yapılmış bir veri aracı." />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
      </head>
      <body>{children}</body>
    </html>
  );
}
