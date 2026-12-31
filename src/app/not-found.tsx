import type { Metadata } from "next";
import Link from "next/link";

import { StatusScreen } from "~/components/auth/status-screen";
import { Button } from "~/components/ui/button";

export const metadata: Metadata = { title: "Página no encontrada" };

export default function NotFound() {
  return (
    <StatusScreen
      title="Esta página no existe"
      description="El enlace está mal escrito o lo que buscabas ya no está."
    >
      <Button asChild className="h-11 w-full text-base">
        <Link href="/">Ir al inicio</Link>
      </Button>
    </StatusScreen>
  );
}
