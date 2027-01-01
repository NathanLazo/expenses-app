"use client";

import { finishReset } from "~/app/(auth)/actions";
import { PasswordField } from "~/components/auth/access-fields";
import { AccessForm, useAccess } from "~/components/auth/access-form";
import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";

export function ChoosePassword({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  useStones(4);
  const access = useAccess(finishReset);

  return (
    <div className="space-y-8">
      <SceneHeader title="Elige otra contraseña">
        Es para <span className="text-foreground wrap-anywhere">{email}</span>.
        Al guardarla se cierran las sesiones que tengas abiertas.
      </SceneHeader>

      <AccessForm access={access} submitLabel="Guardar y entrar">
        <input type="hidden" name="token" value={token} />
        {/* Para que el gestor de contraseñas sepa de qué cuenta es. */}
        <input
          type="text"
          autoComplete="username"
          value={email}
          readOnly
          hidden
        />
        <PasswordField
          label="Contraseña nueva"
          autoComplete="new-password"
          autoFocus
        />
      </AccessForm>
    </div>
  );
}
