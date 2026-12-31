/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  disable: process.env.NODE_ENV === "development",
  workboxOptions: {
    disableDevLogs: true,
  },
});

/** @type {import("next").NextConfig} */
const config = {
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
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default withPWA(config);
