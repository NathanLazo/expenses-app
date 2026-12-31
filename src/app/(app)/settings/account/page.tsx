import type { Metadata } from "next";

import { AccountSettings } from "~/components/settings/account";
import { buildRouteMetadata } from "~/lib/seo";

export const metadata: Metadata = buildRouteMetadata({
  title: "Cuenta",
  description: "Tu nombre, tu correo y tu contraseña.",
  path: "/settings/account",
});

export default function AccountPage() {
  return <AccountSettings />;
}
