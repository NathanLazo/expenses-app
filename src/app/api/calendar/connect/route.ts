import { type NextRequest, NextResponse } from "next/server";

import { isTimeZone } from "~/lib/civil-date";
import { appUrl } from "~/server/app-url";
import { auth } from "~/server/auth";
import {
  buildConsentUrl,
  isCalendarConfigured,
} from "~/server/calendar/google";
import { startConsent } from "~/server/calendar/oauth-cookie";

/** Manda a la pantalla de permisos de Google. */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.redirect(appUrl("/login"));
  if (!isCalendarConfigured) {
    return NextResponse.redirect(
      appUrl("/subscriptions?calendario=sin-configurar"),
    );
  }

  const requested = request.nextUrl.searchParams.get("tz") ?? "";
  const { state, codeChallenge } = await startConsent({
    userId: session.user.id,
    timeZone: isTimeZone(requested) && requested ? requested : "UTC",
  });

  return NextResponse.redirect(
    buildConsentUrl({
      state,
      codeChallenge,
      loginHint: session.user.email,
    }),
  );
}
