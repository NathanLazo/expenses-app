"use client";

import {
  ThemeProvider as NextThemesProvider,
  type ThemeProviderProps,
  useTheme,
} from "next-themes";
import { useEffect, useState } from "react";

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider {...props}>
      <ThemeColor />
      {children}
    </NextThemesProvider>
  );
}

/** `--background` en cada tema: la etiqueta vive fuera del CSS. */
const BACKGROUND = { light: "#fbfbfc", dark: "#111115" };

/** La barra del navegador sigue el tema del sistema, o el que se haya elegido
 *  aquí si es otro. */
function ThemeColor() {
  const { theme } = useTheme();
  // El servidor no sabe cuál se eligió.
  const [chosen, setChosen] = useState<string>();
  useEffect(() => setChosen(theme), [theme]);

  const colorOf = (scheme: "light" | "dark") =>
    BACKGROUND[chosen === "light" || chosen === "dark" ? chosen : scheme];

  return (
    <>
      <meta
        name="theme-color"
        media="(prefers-color-scheme: light)"
        content={colorOf("light")}
      />
      <meta
        name="theme-color"
        media="(prefers-color-scheme: dark)"
        content={colorOf("dark")}
      />
    </>
  );
}
