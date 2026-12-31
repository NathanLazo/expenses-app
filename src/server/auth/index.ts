import "server-only";

import NextAuth from "next-auth";
import { cache } from "react";

import { authConfig } from "./config";

const { auth: uncachedAuth, handlers, signIn, signOut } = NextAuth(authConfig);

/** Una sola lectura de sesión por render, la pidan cuantos la pidan. */
const auth = cache(uncachedAuth);

export { auth, handlers, signIn, signOut };
