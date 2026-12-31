"use client";

import { useEffect, useRef, useState } from "react";

import { register } from "~/app/(auth)/actions";
import type { Guest } from "~/app/(auth)/guest";
import {
  EmailField,
  NameField,
  PasswordField,
} from "~/components/auth/access-fields";
import {
  AccessForm,
  countReady,
  useAccess,
} from "~/components/auth/access-form";
import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { TextLink } from "~/components/common/text-link";
import { TRIAL_DAYS } from "~/lib/plan";
import { accessHref } from "~/lib/return-to";

export function SignupForm({
  guest,
  returnTo,
  hasTrial,
}: {
  guest: Guest | null;
  returnTo: string;
  hasTrial: boolean;
}) {
  const access = useAccess(register);
  const form = useRef<HTMLFormElement>(null);

  // Una piedra por campo resuelto. La pantalla que sigue empieza en la tercera.
  const [ready, setReady] = useState(0);
  useStones(1 + ready);
  // El correo puede venir ya escrito de la pantalla anterior.
  useEffect(() => {
    if (form.current) setReady(countReady(form.current));
  }, []);

  return (
    <div className="space-y-8">
      {guest ? (
        <SceneHeader title={`Únete a ${guest.workspaceName}`}>
          {guest.inviterName} te invitó. Crea tu cuenta para aceptar.
        </SceneHeader>
      ) : (
        <SceneHeader title="Crea tu cuenta">
          {hasTrial ? `${TRIAL_DAYS} días gratis, sin tarjeta. ` : null}
          En el siguiente paso le pones nombre a tu espacio.
        </SceneHeader>
      )}

      <AccessForm
        ref={form}
        access={access}
        submitLabel="Crear cuenta"
        onInput={({ currentTarget }) => setReady(countReady(currentTarget))}
      >
        <input type="hidden" name="volver" value={returnTo} />
        <NameField autoFocus />
        <EmailField autoComplete="email" invitedAs={guest?.emailHint} />
        <PasswordField autoComplete="new-password" />
      </AccessForm>

      <p className="text-muted-foreground text-ui">
        ¿Ya tienes cuenta?{" "}
        <TextLink href={accessHref("/login", returnTo)} prefetch>
          Entra
        </TextLink>
      </p>
    </div>
  );
}
