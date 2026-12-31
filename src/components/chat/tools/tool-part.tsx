"use client";

import {
  CalendarRange,
  ChartColumn,
  Landmark,
  type LucideIcon,
  Pencil,
  Repeat2,
  Search,
  Tags,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";

import {
  EditedExpense,
  EditedIncome,
  ExistingExpense,
  ExistingIncome,
  MovementSkeleton,
  NewCategory,
  NewClient,
  NewExpense,
  NewIncome,
  NewSubscription,
} from "~/components/chat/tools/action-bodies";
import {
  ClientShares,
  PeriodSummary,
  TaxReserveCard,
  TrendCard,
} from "~/components/chat/tools/insight-cards";
import {
  ExpenseList,
  IncomeList,
  SubscriptionCards,
} from "~/components/chat/tools/list-cards";
import type { LookupRole } from "~/components/chat/tools/lookup-role";
import {
  type ActionCopy,
  ApprovalCard,
  type CallPhase,
  StatusLine,
} from "~/components/chat/tools/tool-shell";
import { useAppSettings } from "~/hooks/use-app-settings";
import {
  isDestructive,
  isPending,
  isUnknownResult,
  type ToolPart as ToolPartValue,
} from "~/lib/chat-approvals";
import { toChatExpense, toChatIncome } from "~/lib/chat-movements";
import { api } from "~/trpc/react";

/** Lo que una confirmación necesita saber del resto de la conversación. */
export type Approvals = {
  /** Cuántas esperan respuesta. */
  pendingCount: number;
  /** La que se confirma con Enter. */
  shortcutId: string | null;
  onAnswer: (approvalId: string, isApproved: boolean) => void;
};

type ToolPartProps = Approvals & { part: ToolPartValue };

export function ToolPart({
  part,
  role,
  ...approvals
}: ToolPartProps & { role: LookupRole }) {
  const action = (copy: ActionCopy, body: ReactNode) => (
    <Action part={part} copy={copy} {...approvals}>
      {body}
    </Action>
  );

  switch (part.type) {
    /* ------------------------------------------------------- consultas */
    case "tool-listCategories":
      return (
        <Lookup
          part={part}
          icon={Tags}
          role="step"
          running="Revisando tus categorías"
          done="Revisé tus categorías"
          failed="No pude revisar tus categorías"
        />
      );
    case "tool-listClients":
      return (
        <Lookup
          part={part}
          icon={Users}
          role="step"
          running="Revisando tus clientes"
          done="Revisé tus clientes"
          failed="No pude revisar tus clientes"
        />
      );
    case "tool-listExpenses":
      return (
        <Lookup
          part={part}
          role={role}
          icon={Search}
          running="Buscando en tus gastos"
          done="Busqué en tus gastos"
          failed="No pude buscar en tus gastos"
        >
          {part.state === "output-available" ? (
            <ExpenseList input={part.input} output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-listIncomes":
      return (
        <Lookup
          part={part}
          role={role}
          icon={Search}
          running="Buscando en tus ingresos"
          done="Busqué en tus ingresos"
          failed="No pude buscar en tus ingresos"
        >
          {part.state === "output-available" ? (
            <IncomeList input={part.input} output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-listSubscriptions":
      return (
        <Lookup
          part={part}
          icon={Repeat2}
          running="Revisando tus suscripciones"
          failed="No pude revisar tus suscripciones"
        >
          {part.state === "output-available" ? (
            <SubscriptionCards output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-getPeriodSummary":
      return (
        <Lookup
          part={part}
          icon={CalendarRange}
          running="Sacando cuentas del periodo"
          failed="No pude sacar las cuentas del periodo"
        >
          {part.state === "output-available" && part.output.ok ? (
            <PeriodSummary output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-getTrend":
      return (
        <Lookup
          part={part}
          icon={ChartColumn}
          running="Comparando periodos"
          failed="No pude comparar los periodos"
        >
          {part.state === "output-available" && part.output.ok ? (
            <TrendCard output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-getIncomeByClient":
      return (
        <Lookup
          part={part}
          icon={Users}
          running="Repartiendo por cliente"
          failed="No pude repartir por cliente"
        >
          {part.state === "output-available" && part.output.ok ? (
            <ClientShares input={part.input} output={part.output} />
          ) : null}
        </Lookup>
      );
    case "tool-getTaxReserve":
      return (
        <Lookup
          part={part}
          icon={Landmark}
          running="Calculando el apartado"
          failed="No pude calcular el apartado"
        >
          {part.state === "output-available" && part.output.ok ? (
            <TaxReserveCard output={part.output} />
          ) : null}
        </Lookup>
      );

    /* ------------------------------------------------------- escrituras */
    case "tool-createExpense":
      return action(
        {
          title: "Nuevo gasto",
          confirm: "Registrar",
          dismiss: "Descartar",
          preparing: "Preparando el gasto",
          running: "Registrando",
          done: "Registrado en tus gastos",
          denied: "No se registró",
          failed: "No se pudo registrar el gasto",
          href: "/expenses",
          link: "Ver gastos",
        },
        proposal(part, (input) => <NewExpense input={input} />),
      );
    case "tool-createIncome":
      return action(
        {
          title: "Nuevo ingreso",
          confirm: "Registrar",
          dismiss: "Descartar",
          preparing: "Preparando el ingreso",
          running: "Registrando",
          done: "Registrado en tus ingresos",
          denied: "No se registró",
          failed: "No se pudo registrar el ingreso",
          href: "/income",
          link: "Ver ingresos",
        },
        proposal(part, (input) => <NewIncome input={input} />),
      );
    case "tool-createSubscription":
      return action(
        {
          title: "Nueva suscripción",
          confirm: "Registrar",
          dismiss: "Descartar",
          preparing: "Preparando la suscripción",
          running: "Registrando",
          done: "Registrada en tus suscripciones",
          denied: "No se registró",
          failed: "No se pudo registrar la suscripción",
          href: "/subscriptions",
          link: "Ver suscripciones",
        },
        proposal(part, (input) => <NewSubscription input={input} />),
      );
    case "tool-createCategory":
      return action(
        {
          title: "Nueva categoría",
          confirm: "Crear",
          dismiss: "Descartar",
          preparing: "Preparando la categoría",
          running: "Creando",
          done: "Categoría creada",
          denied: "No se creó",
          failed: "No se pudo crear la categoría",
          href: "/categories",
          link: "Ver categorías",
        },
        proposal(part, (input) => <NewCategory input={input} />),
      );
    case "tool-createClient":
      return action(
        {
          title: "Nuevo cliente",
          confirm: "Crear",
          dismiss: "Descartar",
          preparing: "Preparando el cliente",
          running: "Creando",
          done: "Cliente creado",
          denied: "No se creó",
          failed: "No se pudo crear el cliente",
          href: "/income",
          link: "Ver ingresos",
        },
        proposal(part, (input) => <NewClient input={input} />),
      );
    case "tool-updateExpense":
      return <ExpenseEdit part={part} {...approvals} />;
    case "tool-deleteExpense":
      return <ExpenseRemoval part={part} {...approvals} />;
    case "tool-updateIncome":
      return <IncomeEdit part={part} {...approvals} />;
    case "tool-deleteIncome":
      return <IncomeRemoval part={part} {...approvals} />;
    default:
      return null;
  }
}

type PartOf<Type extends ToolPartValue["type"]> = Extract<
  ToolPartValue,
  { type: Type }
>;

type InputOf<Part extends ToolPartValue> = NonNullable<
  Exclude<Part, { state: "input-streaming" }>["input"]
>;

const proposal = <Part extends ToolPartValue>(
  part: Part,
  render: (input: InputOf<Part>) => ReactNode,
) => {
  const input = inputOf(part);
  return input ? render(input) : null;
};

/** Lo que propone el modelo, cuando ya terminó de escribirlo. */
function inputOf<Part extends ToolPartValue>(part: Part) {
  const input: unknown = part.state === "input-streaming" ? null : part.input;
  return (input ?? null) as InputOf<Part> | null;
}

/* ----------------------------------------------------------------- consultas */

function Lookup({
  part,
  role = "answer",
  icon,
  running,
  done,
  failed,
  children,
}: {
  part: ToolPartValue;
  role?: LookupRole;
  icon: LucideIcon;
  running: string;
  /** Lo que se lee cuando sólo fue un paso y no hay nada que enseñar. */
  done?: string;
  failed: string;
  children?: ReactNode;
}) {
  if (part.state === "output-available" && role !== "undecided") {
    if (role === "step" && done) {
      return <StatusLine icon={icon}>{done}</StatusLine>;
    }
    return children ?? <StatusLine icon={TriangleAlert}>{failed}</StatusLine>;
  }
  if (part.state === "output-error" || part.state === "output-denied") {
    return <StatusLine icon={TriangleAlert}>{failed}</StatusLine>;
  }
  return (
    <StatusLine icon={icon} isRunning>
      {running}
    </StatusLine>
  );
}

/* ---------------------------------------------------------------- escrituras */

function phaseOf(part: ToolPartValue, pendingCount: number): CallPhase | null {
  switch (part.state) {
    case "approval-requested":
      return "waiting";
    case "approval-responded":
      if (!part.approval.approved) return "denied";
      return pendingCount > 0 ? "queued" : "running";
    case "output-denied":
      return "denied";
    case "output-available":
      return "ok" in part.output && part.output.ok ? "done" : "failed";
    case "output-error":
      return isUnknownResult(part) ? "unknown" : "failed";
    default:
      return null;
  }
}

/** Por qué no se pudo, en palabras del servidor. */
const problemOf = (part: ToolPartValue) =>
  part.state === "output-available" && "error" in part.output
    ? part.output.error
    : undefined;

function Action({
  part,
  copy,
  isVerified = false,
  pendingCount,
  shortcutId,
  onAnswer,
  children,
}: ToolPartProps & {
  copy: ActionCopy;
  /** Se cortó, pero ya se comprobó que sí se hizo. */
  isVerified?: boolean;
  children: ReactNode;
}) {
  // El servidor la rechazó antes de preguntar y el modelo la corrige enseguida:
  // enseñarla sería ruido.
  if ("approval" in part && part.approval?.isAutomatic) return null;

  const phase = isVerified ? "done" : phaseOf(part, pendingCount);
  if (!phase) {
    return (
      <StatusLine icon={Pencil} isRunning>
        {copy.preparing}
      </StatusLine>
    );
  }
  if (!children) {
    return <StatusLine icon={TriangleAlert}>{copy.failed}</StatusLine>;
  }

  const approvalId = isPending(part) ? part.approval.id : null;

  return (
    <ApprovalCard
      copy={copy}
      phase={phase}
      problem={problemOf(part)}
      isDestructive={isDestructive(part)}
      isOnly={pendingCount === 1}
      hasShortcut={approvalId !== null && approvalId === shortcutId}
      onAnswer={(isApproved) => {
        if (approvalId) onAnswer(approvalId, isApproved);
      }}
    >
      {children}
    </ApprovalCard>
  );
}

/** El gasto que se quiere cambiar o borrar, tal como está ahora. */
function useExpense(id: string | undefined, isDone: boolean) {
  const { timeZone } = useAppSettings();
  const { data, isError } = api.useExpenses.getOne.useQuery(
    { id: id ?? "" },
    { enabled: Boolean(id) && !isDone },
  );
  return {
    current: data?.result ? toChatExpense(data.result, timeZone) : null,
    isGone: data?.error === "NOT_FOUND",
    problem: isError
      ? "No se pudo leer el gasto"
      : data && !data.result
        ? data.message
        : null,
  };
}

function useIncome(id: string | undefined, isDone: boolean) {
  const { timeZone } = useAppSettings();
  const { data, isError } = api.useIncomes.getOne.useQuery(
    { id: id ?? "" },
    { enabled: Boolean(id) && !isDone },
  );
  return {
    current: data?.result ? toChatIncome(data.result, timeZone) : null,
    isGone: data?.error === "NOT_FOUND",
    problem: isError
      ? "No se pudo leer el ingreso"
      : data && !data.result
        ? data.message
        : null,
  };
}

const EDIT_COPY = {
  confirm: "Guardar cambios",
  dismiss: "Descartar",
  preparing: "Preparando el cambio",
  running: "Guardando",
  denied: "No se cambió nada",
  failed: "No se pudo guardar el cambio",
};

const REMOVAL_COPY = {
  confirm: "Eliminar",
  dismiss: "Conservar",
  running: "Eliminando",
  done: "Eliminado de forma permanente",
  denied: "No se eliminó nada",
};

const EXPENSES = { href: "/expenses", link: "Ver gastos" };
const INCOMES = { href: "/income", link: "Ver ingresos" };

function ExpenseEdit({
  part,
  ...approvals
}: Approvals & { part: PartOf<"tool-updateExpense"> }) {
  const input = inputOf(part);
  const saved =
    part.state === "output-available" && part.output.ok ? part.output : null;
  const { current, problem } = useExpense(input?.id, saved !== null);
  const before = saved?.previous ?? current;

  return (
    <Action
      part={part}
      copy={{
        ...EDIT_COPY,
        ...EXPENSES,
        title: "Editar gasto",
        done: "Gasto actualizado",
      }}
      {...approvals}
    >
      {!input ? null : before ? (
        <EditedExpense input={input} before={before} />
      ) : (
        <Unread text={problem} />
      )}
    </Action>
  );
}

function IncomeEdit({
  part,
  ...approvals
}: Approvals & { part: PartOf<"tool-updateIncome"> }) {
  const input = inputOf(part);
  const saved =
    part.state === "output-available" && part.output.ok ? part.output : null;
  const { current, problem } = useIncome(input?.id, saved !== null);
  const before = saved?.previous ?? current;

  return (
    <Action
      part={part}
      copy={{
        ...EDIT_COPY,
        ...INCOMES,
        title: "Editar ingreso",
        done: "Ingreso actualizado",
      }}
      {...approvals}
    >
      {!input ? null : before ? (
        <EditedIncome input={input} before={before} />
      ) : (
        <Unread text={problem} />
      )}
    </Action>
  );
}

/* Si la respuesta se cortó y el movimiento ya no está, sí se borró: es el único
   caso en el que se sabe sin preguntarle al modelo. */

function ExpenseRemoval({
  part,
  ...approvals
}: Approvals & { part: PartOf<"tool-deleteExpense"> }) {
  const input = inputOf(part);
  const removed =
    part.state === "output-available" && part.output.ok ? part.output : null;
  const { current, isGone, problem } = useExpense(input?.id, removed !== null);
  const expense = removed?.expense ?? current;

  return (
    <Action
      part={part}
      isVerified={isUnknownResult(part) && isGone}
      copy={{
        ...REMOVAL_COPY,
        ...EXPENSES,
        title: "Eliminar gasto",
        preparing: "Buscando el gasto",
        failed: "No se pudo eliminar el gasto",
      }}
      {...approvals}
    >
      {!input ? null : expense ? (
        <ExistingExpense expense={expense} />
      ) : (
        <Unread text={problem && input.label} />
      )}
    </Action>
  );
}

function IncomeRemoval({
  part,
  ...approvals
}: Approvals & { part: PartOf<"tool-deleteIncome"> }) {
  const input = inputOf(part);
  const removed =
    part.state === "output-available" && part.output.ok ? part.output : null;
  const { current, isGone, problem } = useIncome(input?.id, removed !== null);
  const income = removed?.income ?? current;

  return (
    <Action
      part={part}
      isVerified={isUnknownResult(part) && isGone}
      copy={{
        ...REMOVAL_COPY,
        ...INCOMES,
        title: "Eliminar ingreso",
        preparing: "Buscando el ingreso",
        failed: "No se pudo eliminar el ingreso",
      }}
      {...approvals}
    >
      {!input ? null : income ? (
        <ExistingIncome income={income} />
      ) : (
        <Unread text={problem && input.label} />
      )}
    </Action>
  );
}

/** El movimiento todavía no llega, o ya no se puede leer. */
const Unread = ({ text }: { text: string | null }) =>
  text ? (
    <p className="text-title px-4 py-3 font-medium">{text}</p>
  ) : (
    <MovementSkeleton />
  );
