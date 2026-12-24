import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DS Produções | CRM",
  description: "Gestão comercial e relacionamento com clientes da DS Produções."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}