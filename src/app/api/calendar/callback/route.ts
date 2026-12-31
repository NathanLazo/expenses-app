import { type NextRequest, NextResponse } from "next/server";

import { afterResponse } from "~/server/after-response";
import { appUrl } from "~/server/app-url";
import { auth } from "~/server/auth";
import {
  CalendarAccessRevokedError,
  exchangeCode,
} from "~/server/calendar/google";
import { finishConsent } from "~/server/calendar/oauth-cookie";
import {
  releaseAccount,
  saveConnection,
  syncReminders,
} from "~/server/calendar/service";
import { db } from "~/server/db";

const finish = (result: "conectado" | "cancelado" | "permiso" | "error") =>
  NextResponse.redirect(appUrl(`/subscriptions?calendario=${result}`));

/** Regreso de la pantalla de permisos de Google. */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.redirect(appUrl("/login"));
  const userId = session.user.id;

  const params = request.nextUrl.searchParams;
  const consent = await finishConsent({ state: params.get("state"), userId });

  if (params.get("error") === "access_denied") return finish("cancelado");

  const code = params.get("code");
  if (!consent || !code) return finish("error");

  try {
    const { refreshToken, email } = await exchangeCode(code, consent.verifier);
    const replaced = await saveConnection(db, {
      userId,
      googleEmail: email,
      refreshToken,
      timeZone: consent.timeZone,
    });
    if (replaced) afterResponse("calendar", () => releaseAccount(replaced));
  } catch (error) {
    if (error instanceof CalendarAccessRevokedError) return finish("permiso");
    console.error("[calendar/callback]", error);
    return finish("error");
  }

  afterResponse("calendar", () => syncReminders(db, { userId }));
  return finish("conectado");
}
