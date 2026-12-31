/** Cómo se nombra cada rol en la interfaz. */
export const ROLE_LABELS = {
  OWNER: "Cuenta dueña",
  ADMIN: "Administrador",
  MEMBER: "Miembro",
} as const;

/** Los que se pueden dar al invitar. */
export const ASSIGNABLE_ROLES = ["MEMBER", "ADMIN"] as const;
