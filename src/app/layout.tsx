import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DS Produções | CRM",
  description: "CRM oficial da DS Produções: gestão comercial, clientes e oportunidades.",
  icons: { icon: "/ds-producoes.svg", shortcut: "/ds-producoes.svg", apple: "/ds-producoes.svg" }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}