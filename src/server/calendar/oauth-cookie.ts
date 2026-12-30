import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";

import { env } from "~/env";

const COOKIE = "zen.calendar-oauth";
const PATH = "/api/calendar";
const MAX_AGE = 10 * 60;

const payloadSchema = z.object({
  state: z.string(),
  verifier: z.string(),
  userId: z.string(),
  timeZone: z.string(),
});

type Payload = z.infer<typeof payloadSchema>;

/** Prepara el viaje a Google: `state` contra peticiones forjadas y PKCE para
 *  que el código no sirva si alguien lo intercepta. */
export async function startConsent(
  input: Pick<Payload, "userId" | "timeZone">,
) {
  const state = randomBytes(24).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const payload: Payload = { state, verifier, ...input };

  (await cookies()).set(
    COOKIE,
    Buffer.from(JSON.stringify(payload)).toString("base64url"),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
      path: PATH,
      maxAge: MAX_AGE,
    },
  );

  return {
    state,
    codeChallenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

/** Lee la cookie una sola vez y comprueba que el regreso sea el del viaje que
 *  esta misma persona empezó. */
export async function finishConsent(input: {
  state: string | null;
  userId: string;
}): Promise<Payload | null> {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  jar.delete({ name: COOKIE, path: PATH });
  if (!raw || !input.state) return null;

  let payload: Payload;
  try {
    payload = payloadSchema.parse(
      JSON.parse(Buffer.from(raw, "base64url").toString("utf8")),
    );
  } catch {
    return null;
  }

  const expected = Buffer.from(payload.state);
  const received = Buffer.from(input.state);
  const matches =
    expected.length === received.length && timingSafeEqual(expected, received);

  return matches && payload.userId === input.userId ? payload : null;
}
