import type { Metadata } from "next";

import { StatusScreen } from "~/components/auth/status-screen";
import { Reconnect } from "./reconnect";

export const metadata: Metadata = {
  title: "Sin conexión",
  robots: { index: false },
};

/** Lo que enseña el service worker cuando una página no se puede pedir. Conserva
 *  la dirección, así que recargar lleva a donde se iba. */
export default function Offline() {
  return (
    <StatusScreen
      title="Sin conexión"
      description="En cuanto vuelva la red, esta página se abre sola."
    >
      <Reconnect />
    </StatusScreen>
  );
}
