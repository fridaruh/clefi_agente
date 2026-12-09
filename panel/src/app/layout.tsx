import type { Metadata } from "next";
import { Lexend } from "next/font/google";
import "./globals.css";

const lexend = Lexend({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-lexend",
});

export const metadata: Metadata = {
  title: "Panel Clefi | Seguimiento de beneficiarios",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es-CO" className={lexend.variable}>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
