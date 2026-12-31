/** Colores para categorías y clientes. */
export const COLORS = [
  { value: "#3B82F6", name: "Azul" },
  { value: "#EF4444", name: "Rojo" },
  { value: "#10B981", name: "Verde" },
  { value: "#F59E0B", name: "Ámbar" },
  { value: "#8B5CF6", name: "Violeta" },
  { value: "#EC4899", name: "Rosa" },
  { value: "#06B6D4", name: "Cian" },
  { value: "#84CC16", name: "Lima" },
] as const;

/** El color menos repetido, para que lo nuevo no se confunda con lo que hay. */
export function freshColor(used: readonly { color: string }[]): string {
  const count = (value: string) =>
    used.filter(({ color }) => color.toUpperCase() === value).length;

  return COLORS.reduce<string>(
    (best, { value }) => (count(value) < count(best) ? value : best),
    COLORS[0].value,
  );
}

/**
 * Tinta legible encima de un color de categoría. La paleta abarca desde el
 * violeta (luminancia 0.20) hasta el lima (0.48): con blanco fijo la palomita
 * de "seleccionado" cae a 2.0:1 sobre lima y ámbar, por debajo del 3:1 que
 * WCAG 1.4.11 pide a un objeto gráfico. El corte en 0.35 deja el peor caso en
 * 3.5:1 y funciona igual con los colores que vengan de la base de datos.
 */
export function contrastingInk(color: string) {
  const hex = color.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return "#ffffff";

  const channel = (offset: number) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  const luminance =
    0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);

  return luminance > 0.35 ? "#0a0a0a" : "#ffffff";
}
