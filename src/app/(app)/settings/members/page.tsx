import type { Metadata } from "next";

import { Members } from "~/components/settings/members";
import { buildRouteMetadata } from "~/lib/seo";
import { api, HydrateClient } from "~/trpc/server";

export const metadata: Metadata = buildRouteMetadata({
  title: "Personas",
  description: "Quién puede ver y registrar movimientos en el espacio.",
  path: "/settings/members",
});

export default async function MembersPage() {
  await api.useMembers.getAll.prefetch();

  return (
    <HydrateClient>
      <Members />
    </HydrateClient>
  );
}
