/** Un correo que no cabe se parte antes de la arroba, y sólo si aun así no
 *  alcanza, en cualquier letra. */
export function EmailText({ children }: { children: string }) {
  const at = children.lastIndexOf("@");
  return (
    <span className="wrap-anywhere">
      {children.slice(0, at)}
      <wbr />
      {children.slice(at)}
    </span>
  );
}
