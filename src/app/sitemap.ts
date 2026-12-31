import type { MetadataRoute } from "next";

import { siteUrl } from "~/lib/seo";

/** La única página pública: lo demás pide sesión. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: new URL("/login", siteUrl).toString() }];
}
