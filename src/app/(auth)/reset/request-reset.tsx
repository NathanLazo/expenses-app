"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { askForReset } from "~/app/(auth)/actions";
import { EmailField } from "~/components/auth/access-fields";
import { AccessForm, useAccess } from "~/components/auth/access-form";
import { useStones } from "~/components/auth/auth-scene";
import { SceneHeader } from "~/components/auth/scene-layout";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

export function RequestReset({ isExpired }: { isExpired: boolean }) {
  useStones(2);
  const access = useAccess(askForReset);
  const [isBack, setIsBack] = useState(false);

  if (access.state?.status === "sent") {
    return (
      <CheckInbox
        email={access.state.email}
        onChangeEmail={() => {
          setIsBack(true);
          access.setState(null);
        }}
      />
    );
  }

  return (
    <div className={cn("space-y-8", isBack && "fade-enter")}>
      {isExpired ? (
        <SceneHeader title="Ese enlace ya no sirve">
          Venció o ya se usó. Escribe tu correo y te mandamos otro.
        </SceneHeader>
      ) : (
        <SceneHeader title="Recupera tu contraseña">
          Escribe tu correo y te mandamos un enlace para elegir otra.
        </SceneHeader>
      )}

      <AccessForm access={access} submitLabel="Mandar enlace">
        <EmailField autoComplete="username" autoFocus />
      </AccessForm>

      <Button
        asChild
        variant="ghost"
        size="sm"
        className="text-muted-foreground -ml-2.5"
      >
        <Link href="/login">
          <ArrowLeft />
          Volver a entrar
        </Link>
      </Button>
    </div>
  );
}

const WEBMAIL: { test: RegExp; label: string; href: string }[] = [
  {
    test: /@gmail\.com$/,
    label: "Abrir Gmail",
    href: "https://mail.google.com/mail/u/0/",
  },
  {
    test: /@(outlook|hotmail|live)\./,
    label: "Abrir Outlook",
    href: "https://outlook.live.com/mail/0/",
  },
];

function CheckInbox({
  email,
  onChangeEmail,
}: {
  email: string;
  onChangeEmail: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const webmail = WEBMAIL.find(({ test }) => test.test(email));

  // El botón que tenía el foco desapareció: sin esto el lector de pantalla se
  // queda sin saber qué pasó.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="fade-enter space-y-8">
      <header className="space-y-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-heading leading-tight tracking-tight outline-none"
        >
          Revisa tu correo
        </h1>
        <p className="text-muted-foreground text-pretty">
          Si hay una cuenta con{" "}
          <strong className="text-foreground font-medium wrap-anywhere">
            {email}
          </strong>
          , ahí te llega el enlace. Vence en una hora.
        </p>
      </header>

      {webmail ? (
        <Button asChild className="h-11 w-full text-base">
          <a href={webmail.href} target="_blank" rel="noreferrer">
            {webmail.label}
          </a>
        </Button>
      ) : null}

      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground -ml-2.5"
        onClick={onChangeEmail}
      >
        <ArrowLeft />
        Usar otro correo
      </Button>
    </div>
  );
}
