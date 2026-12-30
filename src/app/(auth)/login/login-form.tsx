"use client";

import { ArrowLeft, Loader2, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { useStones } from "~/components/auth/auth-scene";
import { GoogleMark } from "~/components/common/google-mark";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { suggestEmail } from "~/lib/email-typo";
import {
  signInWithEmail,
  signInWithGoogle,
  type EmailSignInState,
} from "./actions";

const RESEND_WAIT_SECONDS = 30;

type LoginFormProps = {
  methods: { google: boolean; email: boolean };
  returnTo: string;
  isInvited: boolean;
  /** Auth.js regresó aquí después de mandar el enlace. */
  linkSent: boolean;
  error: string | null;
};

export function LoginForm({
  methods,
  returnTo,
  isInvited,
  linkSent,
  error,
}: LoginFormProps) {
  useStones(5);
  const reduceMotion = useReducedMotion();
  const [state, submit, isPending] = useActionState<EmailSignInState, FormData>(
    signInWithEmail,
    { status: "idle" },
  );
  const [email, setEmail] = useState("");
  /** Envío que la persona ya descartó para escribir otro correo. */
  const [dismissedAt, setDismissedAt] = useState(0);

  const sent = state.status === "sent" && state.at !== dismissedAt;
  const showSent = sent || (linkSent && state.status === "idle");

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={showSent ? "enviado" : "entrar"}
        initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
        animate={{
          opacity: 1,
          y: 0,
          transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
        }}
        exit={{ opacity: 0, transition: { duration: 0.1 } }}
      >
        {showSent ? (
          <CheckInbox
            email={sent ? state.email : null}
            sentAt={sent ? state.at : 0}
            returnTo={returnTo}
            isPending={isPending}
            submit={submit}
            onChangeEmail={() => setDismissedAt(sent ? state.at : 0)}
          />
        ) : (
          <div className="space-y-8">
            <header className="space-y-2">
              <h1 className="text-heading leading-tight tracking-tight text-balance">
                {isInvited ? "Entra para unirte" : "Tu dinero, en calma"}
              </h1>
              <p className="text-muted-foreground text-pretty">
                {isInvited
                  ? "Usa el mismo correo al que llegó la invitación."
                  : "Gastos, ingresos y suscripciones de tu casa en un solo lugar."}
              </p>
            </header>

            {error ? <Notice>{error}</Notice> : null}
            {!methods.google && !methods.email ? (
              <Notice>
                Falta configurar el acceso: agrega en las variables de entorno
                las credenciales de Google o de Resend.
              </Notice>
            ) : null}

            <div className="space-y-5">
              {methods.google ? (
                <form action={signInWithGoogle}>
                  <input type="hidden" name="volver" value={returnTo} />
                  <GoogleButton />
                </form>
              ) : null}

              {methods.google && methods.email ? (
                <div className="flex items-center gap-4">
                  <span className="bg-border h-px flex-1" />
                  <span className="text-muted-foreground text-ui">o</span>
                  <span className="bg-border h-px flex-1" />
                </div>
              ) : null}

              {methods.email ? (
                <EmailForm
                  submit={submit}
                  isPending={isPending}
                  email={email}
                  setEmail={setEmail}
                  returnTo={returnTo}
                  error={state.status === "error" ? state.message : null}
                />
              ) : null}
            </div>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p
      role="alert"
      className="text-ui bg-muted flex items-start gap-2 rounded-lg p-3"
    >
      <TriangleAlert className="text-destructive mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant="outline"
      className="relative h-11 w-full text-base"
      disabled={pending}
    >
      <GoogleMark className="size-4" />
      Continuar con Google
      {pending ? <Loader2 className="absolute right-4 animate-spin" /> : null}
    </Button>
  );
}

function EmailForm({
  submit,
  isPending,
  email,
  setEmail,
  returnTo,
  error,
}: {
  submit: (payload: FormData) => void;
  isPending: boolean;
  email: string;
  setEmail: (email: string) => void;
  returnTo: string;
  error: string | null;
}) {
  const [checked, setChecked] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const suggestion = checked ? suggestEmail(email) : null;

  return (
    <form action={submit} className="space-y-4">
      <input type="hidden" name="volver" value={returnTo} />
      <div className="space-y-2">
        <Label htmlFor="correo">Correo</Label>
        <Input
          ref={inputRef}
          id="correo"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder="tu@correo.com"
          className="h-11 md:text-base"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            setChecked(false);
          }}
          onBlur={() => setChecked(true)}
          aria-invalid={error ? true : undefined}
          aria-describedby="correo-ayuda"
        />
        {/* Alto fijo: el mensaje cambia sin mover el botón de abajo. */}
        <p id="correo-ayuda" aria-live="polite" className="text-ui min-h-5">
          {error ? (
            <span className="text-destructive">{error}</span>
          ) : suggestion ? (
            <span className="text-muted-foreground">
              ¿Quisiste decir{" "}
              <button
                type="button"
                className="text-foreground rounded-sm font-medium underline underline-offset-4"
                onClick={() => {
                  setEmail(suggestion);
                  inputRef.current?.focus();
                }}
              >
                {suggestion}
              </button>
              ?
            </span>
          ) : (
            <span className="text-muted-foreground">
              Te mandamos un enlace para entrar, sin contraseña.
            </span>
          )}
        </p>
      </div>
      <Button
        type="submit"
        className="relative h-11 w-full text-base"
        disabled={isPending}
      >
        Recibir enlace
        {isPending ? (
          <Loader2 className="absolute right-4 animate-spin" />
        ) : null}
      </Button>
    </form>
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

function useSecondsSince(start: number, limit: number) {
  const [now, setNow] = useState(start);
  useEffect(() => {
    if (!start) return;
    setNow(Date.now());
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (Date.now() - start >= limit * 1000) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [start, limit]);
  return Math.max(0, limit - Math.floor((now - start) / 1000));
}

function CheckInbox({
  email,
  sentAt,
  returnTo,
  isPending,
  submit,
  onChangeEmail,
}: {
  email: string | null;
  sentAt: number;
  returnTo: string;
  isPending: boolean;
  submit: (payload: FormData) => void;
  onChangeEmail: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const waiting = useSecondsSince(sentAt, RESEND_WAIT_SECONDS);
  const webmail = WEBMAIL.find(({ test }) => email && test.test(email));

  // El formulario que tenía el foco desapareció: sin esto el lector de pantalla
  // se queda sin saber qué pasó.
  useEffect(() => heading.current?.focus(), []);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1
          ref={heading}
          tabIndex={-1}
          className="text-heading leading-tight tracking-tight outline-none"
        >
          Revisa tu correo
        </h1>
        <p className="text-muted-foreground text-pretty">
          Mandamos un enlace para entrar
          {email ? (
            <>
              {" "}
              a{" "}
              <strong className="text-foreground font-medium wrap-anywhere">
                {email}
              </strong>
            </>
          ) : null}
          . Vence en 24 horas y sirve una sola vez.
        </p>
      </header>

      <div className="space-y-3">
        {webmail ? (
          <Button asChild className="h-11 w-full text-base">
            <a href={webmail.href} target="_blank" rel="noreferrer">
              {webmail.label}
            </a>
          </Button>
        ) : null}

        {email ? (
          <form action={submit}>
            <input type="hidden" name="volver" value={returnTo} />
            <input type="hidden" name="email" value={email} />
            <Button
              type="submit"
              variant="outline"
              className="h-11 w-full text-base tabular-nums"
              disabled={isPending || waiting > 0}
            >
              {waiting > 0
                ? `Mandar otra vez en ${waiting} s`
                : "Mandar otra vez"}
            </Button>
          </form>
        ) : null}
      </div>

      {email ? (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground -ml-2.5"
          onClick={onChangeEmail}
        >
          <ArrowLeft />
          Usar otro correo
        </Button>
      ) : (
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-muted-foreground -ml-2.5"
        >
          <a href="/login">
            <ArrowLeft />
            Volver
          </a>
        </Button>
      )}
    </div>
  );
}
