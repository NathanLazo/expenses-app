"use client";

import { login } from "~/app/(auth)/actions";
import type { Guest } from "~/app/(auth)/guest";
import { EmailField, PasswordField } from "~/components/auth/access-fields";
import { AccessForm, useAccess } from "~/components/auth/access-form";
import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { TextLink } from "~/components/common/text-link";
import { accessHref } from "~/lib/return-to";

export function LoginForm({
  guest,
  returnTo,
  canReset,
}: {
  guest: Guest | null;
  returnTo: string;
  /** Sin envío de correos no hay cómo recuperar una contraseña. */
  canReset: boolean;
}) {
  useStones(guest ? 3 : 5);
  const access = useAccess(login);

  return (
    <div className="space-y-8">
      {guest ? (
        <SceneHeader title={`Entra para unirte a ${guest.workspaceName}`}>
          {guest.inviterName} te invitó. Entra con tu cuenta para aceptar.
        </SceneHeader>
      ) : (
        <SceneHeader title="Tu dinero, en calma">
          Gastos, ingresos y suscripciones de tu casa en un solo lugar.
        </SceneHeader>
      )}

      <AccessForm access={access} submitLabel="Entrar">
        <input type="hidden" name="volver" value={returnTo} />
        <EmailField
          autoComplete="username"
          invited={guest?.email}
          autoFocus={!guest}
        />
        <PasswordField
          autoComplete="current-password"
          autoFocus={Boolean(guest)}
          aside={
            canReset ? (
              <TextLink href="/reset" prefetch className="font-normal">
                ¿La olvidaste?
              </TextLink>
            ) : null
          }
        />
      </AccessForm>

      <p className="text-muted-foreground text-ui">
        ¿Primera vez?{" "}
        <TextLink href={accessHref("/signup", returnTo)} prefetch>
          Crea tu cuenta
        </TextLink>
      </p>
    </div>
  );
}
