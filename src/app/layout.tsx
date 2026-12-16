import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import cfg from "@/lib/brand.json";
import { Nav } from "./nav";
import { RegisterServiceWorker } from "./pwa";
import "./globals.css";
import "./brand.css";

/** FIELDNOTES_BRAND picks the palette at runtime (field, ink or clay); see src/lib/brand.json. */
const requested = process.env.FIELDNOTES_BRAND;
const brandId = requested && requested in cfg.brands ? requested : cfg.default;
const palette = cfg.brands[brandId as keyof typeof cfg.brands];

export const metadata: Metadata = {
  title: { default: cfg.name, template: `%s · ${cfg.name}` },
  description: cfg.tagline,
  icons: { icon: "/icon.svg" },
  appleWebApp: { capable: true, title: cfg.name, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: palette.light.bg },
    { media: "(prefers-color-scheme: dark)", color: palette.dark.bg },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-brand={brandId}>
      <body>
        <RegisterServiceWorker />
        <Nav />
        {children}
      </body>
    </html>
  );
}
