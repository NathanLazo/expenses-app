import { Trash2 } from "lucide-react";

import { Button } from "~/components/ui/button";
import { ModalFooter } from "~/components/ui/responsive-modal";

/** Pie de los formularios en modal. En el teléfono la hoja ya se cierra
 *  arrastrando, así que cancelar sólo está en escritorio. */
export function FormFooter({
  submitLabel,
  isPending,
  isBlocked,
  onCancel,
  onDelete,
}: {
  submitLabel: string;
  isPending?: boolean;
  /** Todavía no se puede enviar, por ejemplo mientras sube una foto. */
  isBlocked?: boolean;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  return (
    <ModalFooter>
      {onDelete ? (
        <Button
          type="button"
          variant="ghost"
          className="text-destructive hover:text-destructive hover:bg-destructive/10 mr-auto -ml-2 px-2"
          disabled={isPending}
          onClick={onDelete}
        >
          <Trash2 />
          Eliminar
        </Button>
      ) : null}
      <Button
        type="button"
        variant="outline"
        className="max-md:hidden"
        onClick={onCancel}
        disabled={isPending}
      >
        Cancelar
      </Button>
      <Button
        type="submit"
        className="max-md:h-11 max-md:flex-1"
        disabled={Boolean(isPending) || isBlocked}
      >
        {submitLabel}
      </Button>
    </ModalFooter>
  );
}
