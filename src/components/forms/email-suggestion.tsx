import { TEXT_LINK_CLASS } from "~/components/common/text-link";

/** La corrección de un correo mal escrito, a un toque. */
export function EmailSuggestion({
  email,
  onAccept,
}: {
  email: string;
  onAccept: () => void;
}) {
  return (
    <>
      ¿Quisiste decir{" "}
      <button type="button" className={TEXT_LINK_CLASS} onClick={onAccept}>
        {email}
      </button>
      ?
    </>
  );
}
