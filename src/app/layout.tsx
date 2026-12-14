import type { Metadata, Viewport } from "next";
// Fuentes autoalojadas desde npm: el build no depende de que Google Fonts responda.
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Empanadas caseras · Pedidos por encargo",
  description: "Hacé tu pedido de empanadas caseras. Retiro en Barrio Sur o Barrio El Bosque, o delivery.",
};

export const viewport: Viewport = { themeColor: "#2b1a12" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  );
}
