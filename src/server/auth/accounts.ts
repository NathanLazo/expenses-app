import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";

import { env } from "~/env";
import { passwordProblem } from "~/lib/password";
import { afterResponse } from "~/server/after-response";
import { DomainError } from "~/server/api/contract";
import { isPlatformOwner } from "~/server/billing/config";
import { appUrl } from "~/server/app-url";
import { fingerprint, hasRoom, HOUR, MINUTE } from "~/server/counters";
import { sendPasswordReset } from "~/server/email/messages";
import { hashPassword, verifyPassword } from "./password";
import { createResetToken, readResetToken } from "./reset-token";
import { isSameSecret } from "./secret";

type Room = { key: string; limit: number; window: number };

async function requireRoom(db: PrismaClient, rooms: Room[]) {
  const answers = await Promise.all(rooms.map((room) => hasRoom(db, room)));
  if (answers.includes(false)) {
    throw new DomainError(
      "LIMIT_REACHED",
      "Demasiados intentos. Espera unos minutos",
    );
  }
}

function assertPassword(password: string, email: string) {
  const problem = passwordProblem(password, email);
  if (problem) throw new DomainError("VALIDATION_ERROR", problem);
}

/** Cupo por IP. En IPv6 cada conexión recibe millones de direcciones: se cuenta
 *  por red. */
function roomForIp(name: string, ip: string | null, limit: number): Room[] {
  if (!ip) return [];
  const network = ip.split(":").slice(0, 4).join(":");
  return [{ key: `${name}:ip:${fingerprint(network)}`, limit, window: HOUR }];
}

/**
 * Comprueba correo y contraseña y devuelve la cuenta. Los cupos cuentan por
 * correo, por IP y por la pareja: el de la pareja frena a quien insiste con una
 * cuenta sin dejar fuera a su dueña, que entra desde otro lado.
 */
export async function signIn(
  db: PrismaClient,
  { email, password }: { email: string; password: string },
  ip: string | null,
) {
  await requireRoom(db, [
    {
      key: `login:pair:${fingerprint(`${email} ${ip}`)}`,
      limit: 10,
      window: 15 * MINUTE,
    },
    { key: `login:email:${fingerprint(email)}`, limit: 50, window: HOUR },
    ...roomForIp("login", ip, 50),
  ]);

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });
  const matches = await verifyPassword(user?.passwordHash, password);
  if (user && matches) return user.id;

  if (!user?.passwordHash && isPlatformOwner(email)) {
    return activateOwner(db, email, password);
  }
  throw wrongCredentials();
}

const wrongCredentials = () =>
  new DomainError("UNAUTHORIZED", "Correo o contraseña incorrectos");

/**
 * Primera entrada de quien opera la plataforma. Su correo exime del cobro y da
 * los datos anteriores a los espacios, y nadie comprueba que un correo sea de
 * quien lo escribe: por eso esa cuenta no se registra en la pantalla y nace aquí.
 */
async function activateOwner(
  db: PrismaClient,
  email: string,
  password: string,
) {
  const initial = env.PLATFORM_OWNER_INITIAL_PASSWORD;
  if (!initial) {
    console.warn(
      "[auth] La cuenta dueña no tiene contraseña: falta PLATFORM_OWNER_INITIAL_PASSWORD",
    );
  }
  if (!initial || !isSameSecret(password, initial)) throw wrongCredentials();

  const passwordHash = await hashPassword(password);
  const { id } = await db.user.upsert({
    where: { email },
    create: { email, passwordHash },
    update: { passwordHash },
    select: { id: true },
  });
  return id;
}

export async function signUp(
  db: PrismaClient,
  input: { name: string; email: string; password: string },
  ip: string | null,
) {
  const { name, email, password } = input;
  assertPassword(password, email);
  await requireRoom(db, roomForIp("signup", ip, 10));

  const passwordHash = await hashPassword(password);
  if (isPlatformOwner(email)) {
    console.warn(
      "[auth] Los correos de PLATFORM_OWNER_EMAILS no se registran: entran con PLATFORM_OWNER_INITIAL_PASSWORD",
    );
    throw emailTaken();
  }

  try {
    const { id } = await db.user.create({
      data: { name, email, passwordHash },
      select: { id: true },
    });
    return id;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw emailTaken();
    }
    throw error;
  }
}

const emailTaken = () =>
  new DomainError("CONFLICT", "Ya hay una cuenta con ese correo");

/** Guarda la contraseña y cierra las demás sesiones, por si alguna era de quien
 *  no debía. */
async function setPassword(
  db: PrismaClient,
  { id: userId, email }: { id: string; email: string },
  password: string,
  keepSessionId?: string,
) {
  assertPassword(password, email);
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({
      where: { id: userId },
      data: { passwordHash },
      select: { id: true },
    }),
    db.session.deleteMany({
      where: keepSessionId
        ? { userId, id: { not: keepSessionId } }
        : { userId },
    }),
  ]);
}

export const renameUser = (db: PrismaClient, session: Session, name: string) =>
  db.user.update({
    where: { id: session.user.id },
    data: { name },
    select: { id: true, name: true },
  });

export async function changePassword(
  db: PrismaClient,
  session: Session,
  input: { current: string; next: string },
) {
  const { id } = session.user;
  await requireRoom(db, [
    { key: `password:${id}`, limit: 10, window: 15 * MINUTE },
  ]);

  const { passwordHash } = await db.user.findUniqueOrThrow({
    where: { id },
    select: { passwordHash: true },
  });
  if (!(await verifyPassword(passwordHash, input.current))) {
    throw new DomainError("FORBIDDEN", "Esa no es tu contraseña actual");
  }

  await setPassword(db, session.user, input.next, session.sessionId);
}

/** Contesta lo mismo haya cuenta o no, y el correo sale después de responder
 *  para que el tiempo tampoco lo diga. */
export async function requestPasswordReset(
  db: PrismaClient,
  email: string,
  ip: string | null,
) {
  await requireRoom(db, [
    {
      key: `reset:email:${fingerprint(email)}`,
      limit: 3,
      window: 10 * MINUTE,
    },
    ...roomForIp("reset", ip, 20),
  ]);

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true },
  });
  if (!user) return;

  const url = appUrl(`/reset?token=${createResetToken(user)}`);
  afterResponse("password-reset", () => sendPasswordReset({ to: email, url }));
}

/** De quién es el enlace, o `null` si ya no sirve. */
export const findResetEmail = async (db: PrismaClient, token: string) =>
  (await readResetToken(db, token))?.email ?? null;

export async function resetPassword(
  db: PrismaClient,
  { token, password }: { token: string; password: string },
) {
  const user = await readResetToken(db, token);
  if (!user) {
    throw new DomainError("NOT_FOUND", "El enlace venció o ya se usó");
  }

  await setPassword(db, user, password);
  return user.id;
}
