/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  /*
   * Páginas y API traen datos privados: no se guardan en el equipo, donde otra
   * cuenta podría encontrarlos. Sin red se enseña `app/~offline`.
   */
  cacheStartUrl: false,
  dynamicStartUrl: false,
  customWorkerSrc: "src/service-worker",
  // Recargar al volver la red tiraría lo que se esté escribiendo, y React Query
  // ya se pone al día solo.
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
    runtimeCaching: [
      {
        urlPattern: ({ request }) => request.mode === "navigate",
        handler: "NetworkOnly",
        // El plugin sólo conecta la página sin conexión a rutas con `options`.
        options: {},
      },
    ],
  },
});

/** Las fotos sólo salen de nuestro store. Su nombre viene en el token. */
const blobStore = process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3];

/** @type {import("next").NextConfig} */
const config = {
  headers: () =>
    Promise.resolve([
      {
        source: "/:path*",
        headers: [
          // Ningún sitio puede mostrar la app dentro de la suya.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ]),
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    /*
     * Volver a una página reciente es inmediato. Lo que se ve no se queda viejo:
     * los datos viven en React Query, que se actualiza con cada cambio.
     */
    staleTimes: { dynamic: 30 },
    /*
     * Este panel de desarrollo mete un hermano junto a cada segmento y, con
     * React 19.2, eso hace que los `useId` salgan distintos si el HTML tarda en
     * llegar. Sin él, desarrollo y producción arman el mismo árbol.
     */
    devtoolSegmentExplorer: false,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: `${blobStore?.toLowerCase() ?? "*"}.public.blob.vercel-storage.com`,
      },
    ],
  },
};

export default withPWA(config);
