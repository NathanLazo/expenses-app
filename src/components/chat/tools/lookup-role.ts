import { isStaticToolUIPart } from "ai";

import type { ToolPart } from "~/lib/chat-approvals";
import type { ChatMessagePart } from "~/lib/chat-types";

/**
 * Para qué fue una búsqueda. Antes de cambiar o borrar algo hay que buscarlo, y
 * esa lista sólo repetiría lo que ya enseña la confirmación.
 */
export type LookupRole = "answer" | "step" | "undecided";

/** Con más filas que éstas casi siempre es la respuesta: se enseña sin esperar. */
const FEW_ROWS = 3;

const TARGETS: ToolPart["type"][] = [
  "tool-updateExpense",
  "tool-deleteExpense",
  "tool-updateIncome",
  "tool-deleteIncome",
];

function foundIds(part: ChatMessagePart | undefined) {
  if (!part || !isStaticToolUIPart(part)) return [];
  if (part.state !== "output-available") return [];
  if (part.type === "tool-listExpenses") {
    return part.output.expenses.map(({ id }) => id);
  }
  if (part.type === "tool-listIncomes") {
    return part.output.incomes.map(({ id }) => id);
  }
  return [];
}

export function lookupRole(
  parts: ChatMessagePart[],
  index: number,
  isWriting: boolean,
): LookupRole {
  const ids = foundIds(parts[index]);
  if (ids.length === 0) return "answer";

  const later = parts.slice(index + 1);
  const targets = later
    .filter(isStaticToolUIPart)
    .filter(({ type }) => TARGETS.includes(type));
  const targetIds = targets.flatMap(({ input }) =>
    input && typeof input === "object" && "id" in input ? [input.id] : [],
  );
  if (ids.every((id) => targetIds.includes(id))) return "step";

  if (!isWriting || ids.length > FEW_ROWS) return "answer";
  const isTargetComing = targets.some(
    ({ state }) => state === "input-streaming",
  );
  const hasMovedOn = later.some((part) =>
    part.type === "text" ? part.text.trim() !== "" : isStaticToolUIPart(part),
  );
  return isTargetComing || !hasMovedOn ? "undecided" : "answer";
}
