import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { findResetEmail } from "~/server/auth/accounts";
import { db } from "~/server/db";
import { isEmailConfigured } from "~/server/email/messages";
import { ChoosePassword } from "./choose-password";
import { RequestReset } from "./request-reset";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  robots: { index: false },
};

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;

  if (typeof token === "string") {
    const email = await findResetEmail(db, token);
    if (email) return <ChoosePassword token={token} email={email} />;
  }
  if (!isEmailConfigured()) redirect("/login");
  return <RequestReset isExpired={token !== undefined} />;
}
