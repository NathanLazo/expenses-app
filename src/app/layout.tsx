import "~/styles/globals.css";

import { type Metadata, type Viewport } from "next";
import { Space_Grotesk } from "next/font/google";

import { Providers } from "~/components/providers";
import { siteConfig, siteUrl } from "~/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: siteConfig.name,
    template: `${siteConfig.name} - %s`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    // "black-translucent" escribe la hora en blanco también sobre fondo claro.
    statusBarStyle: "default",
    title: siteConfig.name,
    startupImage: ["/icons/launchericon-512x512.png"],
  },
  icons: [
    { rel: "icon", url: "/favicon.ico" },
    { rel: "apple-touch-icon", url: "/icons/launchericon-192x192.png" },
    {
      rel: "apple-touch-icon",
      sizes: "144x144",
      url: "/icons/launchericon-144x144.png",
    },
  ],
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    title: siteConfig.name,
    description: siteConfig.description,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // De borde a borde: el contenido se aparta con `env(safe-area-inset-*)`.
  viewportFit: "cover",
  // El teclado encoge la página en vez de taparla.
  interactiveWidget: "resizes-content",
};

/*
 * Space Grotesk cubre 300-700 en un solo archivo variable, que es justo lo que
 * pide la escala del sistema (cuerpo 400, encabezado 600, display 700).
 * `next/font` la sirve desde el propio dominio y reserva las métricas con la
 * fuente de respaldo, así que no hay salto de layout al cargar.
 */
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-space-grotesk",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={spaceGrotesk.variable} suppressHydrationWarning>
      <body className="min-h-svh antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
