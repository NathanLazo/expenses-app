"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Campo de texto que se guarda solo: al salir de él o con Enter. Escape lo deja
 * como estaba.
 *
 * `commit` guarda y devuelve el problema, si lo hay.
 */
export function useDraft(
  saved: string,
  commit: (text: string) => string | null,
) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const flush = () => {
    if (draft === null) return;
    const problem = draft === saved ? null : commit(draft);
    setError(problem);
    if (!problem) setDraft(null);
  };

  const latest = useRef(flush);
  useEffect(() => {
    latest.current = flush;
  });
  // Al irse de la página con el campo enfocado no siempre hay `blur`.
  useEffect(() => () => latest.current(), []);

  return {
    error,
    value: draft ?? saved,
    onValueChange: (text: string) => {
      // Igual a lo guardado no es un cambio: si otra persona lo actualiza, el
      // campo tiene que enseñar lo nuevo.
      setDraft(text === saved ? null : text);
      setError(null);
    },
    onBlur: flush,
    onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Enter") event.currentTarget.blur();
      if (event.key === "Escape") {
        setDraft(null);
        setError(null);
      }
    },
  };
}
