import "server-only";

import { Resend } from "resend";

import { env } from "~/env";
import { DomainError } from "~/server/api/contract";
import { renderEmail } from "./layout";

export const isEmailConfigured = () =>
  Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);

async function send(message: {
  to: string;
  subject: string;
  html: string;
  text: string;
}) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new DomainError(
      "NOT_CONFIGURED",
      "El envío de correos no está configurado",
    );
  }

  const { error } = await new Resend(env.RESEND_API_KEY).emails.send({
    from: env.EMAIL_FROM,
    ...message,
  });

  // El SDK no lanza: devuelve el error. Sin esto, un remitente sin verificar
  // se vería como "correo enviado".
  if (error) throw new Error(`[email] ${error.name}: ${error.message}`);
}

export async function sendPasswordReset({
  to,
  url,
}: {
  to: string;
  url: string;
}) {
  await send({
    to,
    subject: "Cambia tu contraseña de Zen Expenses",
    ...renderEmail({
      preview: "El enlace vence en una hora.",
      heading: "Cambia tu contraseña",
      paragraphs: ["Usa este enlace para elegir una contraseña nueva."],
      action: { label: "Elegir contraseña", url },
      footnote:
        "El enlace vence en una hora y sólo funciona una vez. Si no lo pediste, ignora este correo: tu contraseña sigue igual.",
    }),
  });
}

export async function sendInvitation(input: {
  to: string;
  url: string;
  workspaceName: string;
  inviterName: string;
}) {
  // El nombre del espacio y el de quien invita los escribe cualquiera que tenga
  // cuenta. Van recortados y sin saltos de línea para que el asunto no sirva
  // para colar otro mensaje con nuestro remitente.
  const tidy = (value: string) =>
    value.replace(/\s+/g, " ").trim().slice(0, 60);
  const workspace = tidy(input.workspaceName);
  const inviter = tidy(input.inviterName);

  await send({
    to: input.to,
    subject: `Te invitaron a ${workspace} en Zen Expenses`,
    ...renderEmail({
      preview: `${inviter} te invitó a llevar los gastos en equipo.`,
      heading: `Únete a ${workspace}`,
      paragraphs: [
        `${inviter} te invitó a su espacio de trabajo en Zen Expenses. Vas a poder ver y registrar los movimientos del espacio.`,
        `Para aceptar, entra o crea tu cuenta con este correo (${input.to}). El enlace es sólo para ti: no lo reenvíes.`,
      ],
      action: { label: "Ver invitación", url: input.url },
      footnote:
        "La invitación vence en 7 días. Si no esperabas este correo, puedes ignorarlo.",
    }),
  });
}
