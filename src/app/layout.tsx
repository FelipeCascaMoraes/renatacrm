import type { Metadata } from "next";
import { Playfair_Display, Poppins } from "next/font/google";
import "./globals.css";
import { SessaoProvider } from "@/lib/sessao";

const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], weight: ["500", "600"] });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: "CRM · Renata Cascaioli",
  description: "CRM com assistente virtual — Renata Cascaioli Estética e Sobrancelhas",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${playfair.variable} ${poppins.variable} h-full antialiased`}>
      <body className="h-full">
        <SessaoProvider>{children}</SessaoProvider>
      </body>
    </html>
  );
}
