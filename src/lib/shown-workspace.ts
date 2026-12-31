export const WORKSPACE_HEADER = "x-zen-workspace";
/** Con qué parámetro se recarga una página que se quedó en el espacio anterior. */
export const STALE_PAGE_PARAM = "otro-espacio";

let shownId: string | null = null;

/**
 * Con qué espacio se cargó esta página. Viaja en cada petición para que, si se
 * cambió de espacio en otra pestaña, ésta no guarde nada en el equivocado. No
 * autoriza: el servidor sólo lo compara con el de la sesión.
 */
export const rememberShownWorkspace = (id: string) => {
  shownId = id;
};

export const shownWorkspaceHeaders = (): Record<string, string> =>
  shownId ? { [WORKSPACE_HEADER]: shownId } : {};
