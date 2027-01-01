/**
 * La red de quien se conecta. En IPv6 cada conexión estrena millones de
 * direcciones cuando quiere: lo que no cambia son los primeros cuatro grupos.
 */
export function networkOf(ip: string | null) {
  const address = ip?.replace(/^::ffff:(?=\d+\.)/i, "") ?? "";
  if (!address.includes(":")) return address;

  // "::" abrevia los grupos en cero que falten para llegar a ocho.
  const [head = "", tail] = address.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : 8 - start.length - end.length;

  return [...start, ...Array<string>(Math.max(zeros, 0)).fill("0"), ...end]
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
}
