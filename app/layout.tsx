import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/familjen-grotesk";
import "./globals.css";

export const metadata: Metadata = {
  title: "Simulador de cortes",
  description: "Experimenta um corte de cabelo na tua fotografia.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#c8dfea" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-PT">
      <body>{children}</body>
    </html>
  );
}
