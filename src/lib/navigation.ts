import {
  Banknote,
  ChartColumnBig,
  LayoutDashboard,
  Receipt,
  Repeat2,
  Settings,
  Sparkles,
  Tags,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** Otras palabras con las que alguien la buscaría en la paleta. */
  keywords: string[];
};

const HOME: NavItem = {
  title: "Inicio",
  href: "/",
  icon: LayoutDashboard,
  keywords: ["resumen", "dashboard", "panel"],
};
const CHAT: NavItem = {
  title: "Chat",
  href: "/chat",
  icon: Sparkles,
  keywords: ["asistente", "ticket", "foto", "ia"],
};
const EXPENSES: NavItem = {
  title: "Gastos",
  href: "/expenses",
  icon: Receipt,
  keywords: ["movimientos", "compras", "transacciones"],
};
const SUBSCRIPTIONS: NavItem = {
  title: "Suscripciones",
  href: "/subscriptions",
  icon: Repeat2,
  keywords: ["recurrentes", "calendario", "recordatorios", "cobros"],
};
const INCOME: NavItem = {
  title: "Ingresos",
  href: "/income",
  icon: Banknote,
  keywords: ["cobros", "clientes", "facturas", "nómina"],
};
const CATEGORIES: NavItem = {
  title: "Categorías",
  href: "/categories",
  icon: Tags,
  keywords: ["presupuestos", "límites"],
};
const REPORTS: NavItem = {
  title: "Reportes",
  href: "/reports",
  icon: ChartColumnBig,
  keywords: ["gráficas", "análisis", "tendencia", "iva"],
};
const SETTINGS: NavItem = {
  title: "Configuración",
  href: "/settings",
  icon: Settings,
  keywords: ["ajustes", "moneda", "corte", "presupuesto", "tema"],
};

/** Grupos del menú lateral. */
export const NAV_GROUPS: NavItem[][] = [
  [HOME, CHAT],
  [EXPENSES, SUBSCRIPTIONS, INCOME],
  [CATEGORIES, REPORTS, SETTINGS],
];

/** Barra inferior: a cada lado del botón central. */
export const TAB_ITEMS = { start: [HOME, EXPENSES], end: [CHAT] } as const;

/** Lo que no cabe en la barra inferior y vive en "Más". */
export const MORE_ITEMS = [
  SUBSCRIPTIONS,
  INCOME,
  CATEGORIES,
  REPORTS,
  SETTINGS,
];

export function isActiveRoute(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
