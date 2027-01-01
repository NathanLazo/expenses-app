import "server-only";

import { Prisma, type PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";

import { env } from "~/env";
import { passwordProblem } from "~/lib/password";
import { afterResponse } from "~/server/after-response";
import { DomainError, notFound } from "~/server/api/contract";
import { isOwnerEmail } from "~/server/billing/config";
import { appUrl } from "~/server/app-url";
import { fingerprint, hasRoom, HOUR, MINUTE } from "~/server/counters";
import { sendPasswordReset } from "~/server/email/messages";
import { networkOf } from "./network";
import { hashPassword, verifyPassword } from "./password";
import { createResetToken, readResetToken } from "./reset-token";
import { isSameSecret } from "./secret";
import type { ProvenAccount } from "./session";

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

const roomForNetwork = (
  name: string,
  ip: string | null,
  limit: number,
): Room[] =>
  ip
    ? [
        {
          key: `${name}:ip:${fingerprint(networkOf(ip))}`,
          limit,
          window: HOUR,
        },
      ]
    : [];

/**
 * Comprueba correo y contraseña. Los cupos cuentan por correo, por red y por la
 * pareja: el de la pareja frena a quien insiste con una cuenta sin dejar fuera a
 * su dueña, que entra desde otro lado.
 */
export async function signIn(
  db: PrismaClient,
  { email, password }: { email: string; password: string },
  ip: string | null,
): Promise<ProvenAccount> {
  await requireRoom(db, [
    {
      key: `login:pair:${fingerprint(`${email} ${networkOf(ip)}`)}`,
      limit: 10,
      window: 15 * MINUTE,
    },
    ...roomForNetwork("login", ip, 50),
  ]);
  // Sólo lo gasta quien tiene los otros. Al revés, desde un solo lugar se podría
  // agotar el de cualquiera y dejarlo fuera.
  await requireRoom(db, [
    { key: `login:email:${fingerprint(email)}`, limit: 50, window: HOUR },
  ]);

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, passwordHash: true, isPlatformOwner: true },
  });
  const matches = await verifyPassword(user?.passwordHash, password);
  if (user?.passwordHash && matches) {
    return { id: user.id, passwordHash: user.passwordHash };
  }

  const isActivated = user?.isPlatformOwner && user.passwordHash;
  if (isOwnerEmail(email) && !isActivated) {
    const isTaken = Boolean(user?.passwordHash);
    return activateOwner(db, { email, password, isTaken });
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
  input: { email: string; password: string; isTaken: boolean },
): Promise<ProvenAccount> {
  const { email, password, isTaken } = input;
  const initial = env.PLATFORM_OWNER_INITIAL_PASSWORD;
  if (!initial) {
    console.warn(
      "[auth] La cuenta dueña no tiene contraseña: falta PLATFORM_OWNER_INITIAL_PASSWORD",
    );
  }
  if (!initial || !isSameSecret(password, initial)) throw wrongCredentials();
  // Alguien registró el correo antes de que entrara a la lista, y en sus espacios
  // puede haber otras personas. Sólo quien ve la base sabe si es quien dice ser.
  if (isTaken) {
    throw new DomainError(
      "CONFLICT",
      "Ese correo ya tenía cuenta. El README dice cómo activarla",
    );
  }

  const passwordHash = await hashPassword(password);
  const owner = { passwordHash, isPlatformOwner: true };
  const [{ id }] = await db.$transaction([
    db.user.upsert({
      // Con contraseña ya es de alguien: la escritura falla en vez de quitársela.
      where: { email, passwordHash: null },
      create: { email, ...owner },
      update: owner,
      select: { id: true },
    }),
    db.session.deleteMany({ where: { user: { email } } }),
  ]);
  return { id, passwordHash };
}

export async function signUp(
  db: PrismaClient,
  input: { name: string; email: string; password: string },
  ip: string | null,
): Promise<ProvenAccount> {
  const { name, email, password } = input;
  assertPassword(password, email);
  await requireRoom(db, roomForNetwork("signup", ip, 10));

  const passwordHash = await hashPassword(password);
  if (isOwnerEmail(email)) {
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
    return { id, passwordHash };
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

/** Cambia la contraseña y cierra las demás sesiones, por si alguna era de quien
 *  no debía. */
async function setPassword(
  db: PrismaClient,
  account: { id: string; email: string; passwordHash: string | null },
  password: string,
  keepSessionId?: string,
): Promise<ProvenAccount> {
  const { id, email } = account;
  assertPassword(password, email);
  const passwordHash = await hashPassword(password);

  await db.$transaction(async (tx) => {
    // Parte de la que se comprobó: dos cambios a la vez no pueden ganar los dos.
    const { count } = await tx.user.updateMany({
      where: { id, passwordHash: account.passwordHash },
      data: { passwordHash },
    });
    if (count === 0) {
      throw new DomainError("CONFLICT", "Tu contraseña acaba de cambiar");
    }

    await tx.session.deleteMany({
      where: {
        userId: id,
        ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
      },
    });
  });
  return { id, passwordHash };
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

  const account = await db.user.findUniqueOrThrow({
    where: { id },
    select: { id: true, email: true, passwordHash: true },
  });
  if (!(await verifyPassword(account.passwordHash, input.current))) {
    throw new DomainError("FORBIDDEN", "Esa no es tu contraseña actual");
  }

  await setPassword(db, account, input.next, session.sessionId);
}

/** Contesta lo mismo haya cuenta o no, y el correo sale después de responder
 *  para que el tiempo tampoco lo diga. */
export async function requestPasswordReset(
  db: PrismaClient,
  email: string,
  ip: string | null,
) {
  await requireRoom(db, roomForNetwork("reset", ip, 20));
  // La ventana dura lo que el enlace: si alguien agota el cupo de otra persona,
  // los que ya le llegaron todavía sirven.
  await requireRoom(db, [
    { key: `reset:email:${fingerprint(email)}`, limit: 3, window: HOUR },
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
  const account = await readResetToken(db, token);
  if (!account) throw notFound("El enlace venció o ya se usó");
  return setPassword(db, account, password);
}
