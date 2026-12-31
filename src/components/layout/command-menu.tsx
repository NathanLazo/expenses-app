"use client";

import {
  Banknote,
  CornerDownLeft,
  CreditCard,
  type LucideIcon,
  Receipt,
  Repeat2,
  Search,
  Sparkles,
  Tags,
  UserPlus,
  UserRound,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useDeferredValue,
  useMemo,
  useState,
} from "react";

import { CategoryIcon } from "~/components/common/category-icon";
import { Kbd } from "~/components/common/kbd";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { ShortcutsDialog } from "~/components/layout/shortcuts-dialog";
import { useShortcuts } from "~/components/layout/use-shortcuts";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "~/components/ui/dialog";
import { useWorkspaceActions } from "~/components/workspace/use-workspace-actions";
import { WorkspaceMark } from "~/components/workspace/workspace-mark";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { createHref } from "~/hooks/use-create-param";
import { leaveForChat } from "~/lib/chat-handoff";
import {
  formatExpenseDate,
  formatExpenseTitle,
  hasExpenseDescription,
} from "~/lib/format";
import { isKeyboardDriven, setInputMode } from "~/lib/input-mode";
import { NAV_GROUPS } from "~/lib/navigation";
import { matchRanges, matchScore } from "~/lib/search-match";
import { THEMES } from "~/lib/themes";
import { api } from "~/trpc/react";

type CommandMenuContextValue = {
  openMenu: () => void;
  openShortcuts: () => void;
};

const CommandMenuContext = createContext<CommandMenuContextValue | null>(null);

export function useCommandMenu() {
  const context = useContext(CommandMenuContext);
  if (!context) throw new Error("Falta <CommandMenuProvider />");
  return context;
}

export function CommandMenuProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  const value = useMemo(
    () => ({
      openMenu: () => setIsMenuOpen(true),
      openShortcuts: () => setIsHelpOpen(true),
    }),
    [],
  );

  useShortcuts({
    toggleMenu: () => setIsMenuOpen((open) => !open),
    openShortcuts: value.openShortcuts,
  });

  return (
    <CommandMenuContext.Provider value={value}>
      {children}
      <Dialog open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        {/* Se abre decenas de veces al día: aparece sin animación. */}
        <DialogContent
          isInstant
          showClose={false}
          className="top-[12svh] block max-w-[calc(100%-1.5rem)] translate-y-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Buscar</DialogTitle>
          <DialogDescription className="sr-only">
            Encuentra gastos, cambia de sección o ejecuta una acción.
          </DialogDescription>
          <Palette onClose={() => setIsMenuOpen(false)} />
        </DialogContent>
      </Dialog>
      <ShortcutsDialog open={isHelpOpen} onOpenChange={setIsHelpOpen} />
    </CommandMenuContext.Provider>
  );
}

const MIN_SEARCH = 2;

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const query = search.trim();

  const { setTheme } = useTheme();
  const { workspace, workspaces, canWrite, canManage, isOwner } =
    useWorkspace();
  const { switchTo } = useWorkspaceActions();
  const { openCreate, openEdit } = useExpenseDialog();

  /** Cierra antes de actuar: si no, el foco regresaría a la paleta. */
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  const go = (href: string) => run(() => router.push(href));
  /** Pasa a otro diálogo en el mismo sitio. */
  const open = (action: () => void) =>
    run(() => {
      if (!isKeyboardDriven()) setInputMode("relay");
      action();
    });

  const askAssistant = run(() => {
    leaveForChat(query);
    router.push("/chat");
  });

  return (
    <Command
      filter={(value, term, keywords) => matchScore(value, term, keywords)}
      loop
    >
      <CommandInput
        placeholder="Busca gastos, secciones o acciones"
        value={search}
        onValueChange={setSearch}
        onKeyDown={(event) => {
          // Esc primero limpia y después cierra.
          if (event.key === "Escape" && search) {
            event.stopPropagation();
            event.preventDefault();
            setSearch("");
          }
        }}
      />
      <CommandList className="max-h-[min(24rem,60svh)]">
        {canWrite ? (
          <CommandGroup heading="Acciones">
            <Item
              label="Nuevo gasto"
              search={query}
              icon={Receipt}
              keywords={["registrar", "agregar", "crear"]}
              onSelect={open(openCreate)}
            />
            <Item
              label="Nueva suscripción"
              search={query}
              icon={Repeat2}
              keywords={["registrar", "agregar", "recurrente"]}
              onSelect={go(createHref("/subscriptions"))}
            />
            <Item
              label="Nuevo ingreso"
              search={query}
              icon={Banknote}
              keywords={["registrar", "agregar", "cobro"]}
              onSelect={go(createHref("/income"))}
            />
            <Item
              label="Nueva categoría"
              search={query}
              icon={Tags}
              keywords={["agregar", "presupuesto"]}
              onSelect={go(createHref("/categories"))}
            />
            {canManage ? (
              <Item
                label="Invitar personas"
                search={query}
                icon={UserPlus}
                keywords={["miembros", "equipo", "compartir"]}
                onSelect={go("/settings/members")}
              />
            ) : null}
          </CommandGroup>
        ) : null}

        <CommandGroup heading="Ir a">
          {NAV_GROUPS.flat().map((item) => (
            <Item
              key={item.href}
              label={item.title}
              search={query}
              icon={item.icon}
              keywords={item.keywords}
              onSelect={go(item.href)}
            />
          ))}
          <Item
            label="Personas"
            search={query}
            icon={Users}
            keywords={["miembros", "equipo", "invitaciones"]}
            onSelect={go("/settings/members")}
          />
          {isOwner ? (
            <Item
              label="Plan y pagos"
              search={query}
              icon={CreditCard}
              keywords={["suscripción", "stripe", "factura", "tarjeta"]}
              onSelect={go("/settings/billing")}
            />
          ) : null}
          <Item
            label="Tu cuenta"
            search={query}
            icon={UserRound}
            keywords={["contraseña", "nombre", "correo", "perfil"]}
            onSelect={go("/settings/account")}
          />
        </CommandGroup>

        {workspaces.length > 1 ? (
          <CommandGroup heading="Espacios">
            {workspaces
              .filter(({ id }) => id !== workspace.id)
              .map((item) => (
                <Item
                  key={item.id}
                  value={`${item.name} ${item.id}`}
                  label={item.name}
                  search={query}
                  leading={
                    <WorkspaceMark
                      name={item.name}
                      className="size-6 text-xs"
                    />
                  }
                  keywords={["espacio", "cambiar"]}
                  onSelect={run(() => switchTo(item.id))}
                />
              ))}
          </CommandGroup>
        ) : null}

        {query ? (
          <CommandGroup heading="Tema">
            {THEMES.map((option) => (
              <Item
                key={option.value}
                label={`Tema ${option.label.toLowerCase()}`}
                search={query}
                icon={option.icon}
                keywords={["apariencia", "modo"]}
                onSelect={run(() => setTheme(option.value))}
              />
            ))}
          </CommandGroup>
        ) : null}

        <CategoryResults
          query={query}
          onPick={(id) => go(`/expenses?categoria=${id}`)()}
        />

        <ExpenseResults
          query={query}
          onPick={(expense) => open(() => openEdit(expense))()}
        />

        {query.length >= MIN_SEARCH ? (
          <CommandGroup forceMount heading="Asistente">
            <CommandItem
              forceMount
              value="preguntar-al-asistente"
              onSelect={askAssistant}
              className="text-ui h-10 gap-3 px-2"
            >
              <IconChip icon={Sparkles} />
              <span className="min-w-0 flex-1 truncate">
                Preguntar “{query}”
              </span>
              <EnterHint />
            </CommandItem>
          </CommandGroup>
        ) : (
          <CommandEmpty className="text-muted-foreground text-ui py-10 text-center">
            No hay nada con ese nombre
          </CommandEmpty>
        )}
      </CommandList>
      <footer className="text-muted-foreground hidden items-center gap-4 border-t px-3 py-2 text-xs sm:flex">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> Mover
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>↵</Kbd> Abrir
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd> Cerrar
        </span>
      </footer>
    </Command>
  );
}

function CategoryResults({
  query,
  onPick,
}: {
  query: string;
  onPick: (id: string) => void;
}) {
  const { data } = api.useCategories.getAll.useQuery();
  if (query.length < MIN_SEARCH) return null;

  return (
    <CommandGroup heading="Categorías">
      {data?.result?.map(({ id, name, icon, color }) => (
        <Item
          key={id}
          value={`${name} ${id}`}
          label={name}
          search={query}
          leading={
            <CategoryIcon
              icon={icon}
              color={color}
              className="size-6 text-xs"
            />
          }
          onSelect={() => onPick(id)}
        />
      ))}
    </CommandGroup>
  );
}

function ExpenseResults({
  query,
  onPick,
}: {
  query: string;
  onPick: (
    expense: Parameters<ReturnType<typeof useExpenseDialog>["openEdit"]>[0],
  ) => void;
}) {
  const { formatAmount } = useAppSettings();
  // El valor diferido agrupa lo que se teclea rápido sin poner un temporizador.
  const term = useDeferredValue(query);
  const { data } = api.useExpenses.search.useQuery(
    { query: term },
    {
      enabled: term.length >= MIN_SEARCH,
      placeholderData: (previous) => previous,
    },
  );
  const expenses = data?.result ?? [];

  if (query.length < MIN_SEARCH || expenses.length === 0) return null;

  return (
    <CommandGroup forceMount heading="Gastos">
      {expenses.map((expense) => (
        <CommandItem
          key={expense.id}
          forceMount
          value={`gasto-${expense.id}`}
          onSelect={() => onPick(expense)}
          className="text-ui h-11 gap-3 px-2"
        >
          <CategoryIcon
            icon={expense.category.icon}
            color={expense.category.color}
            className="size-7 text-xs"
          />
          <span className="min-w-0 flex-1 truncate">
            <Highlight text={formatExpenseTitle(expense)} search={query} />
          </span>
          <span className="text-muted-foreground hidden shrink-0 truncate sm:block">
            {hasExpenseDescription(expense) ? expense.category.name : null}
          </span>
          <span className="text-muted-foreground w-28 shrink-0 truncate text-right max-sm:hidden">
            {formatExpenseDate(expense.date)}
          </span>
          <span className="w-24 shrink-0 text-right font-medium tabular-nums">
            {formatAmount(expense.amount)}
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function Item({
  label,
  value = label,
  search,
  icon,
  leading,
  keywords,
  onSelect,
}: {
  label: string;
  value?: string;
  search: string;
  icon?: LucideIcon;
  leading?: React.ReactNode;
  keywords?: string[];
  onSelect: () => void;
}) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className="text-ui h-10 gap-3 px-2"
    >
      {leading ?? <IconChip icon={icon ?? Search} />}
      <span className="min-w-0 flex-1 truncate">
        <Highlight text={label} search={search} />
      </span>
      <EnterHint />
    </CommandItem>
  );
}

function IconChip({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="bg-muted flex size-6 shrink-0 items-center justify-center rounded-sm">
      <Icon className="size-3.5" />
    </span>
  );
}

/** Sólo en la fila seleccionada: dice qué va a pasar con Enter. */
function EnterHint() {
  return (
    <CornerDownLeft
      aria-hidden
      className="text-muted-foreground hidden size-3.5 sm:in-data-[selected=true]:block"
    />
  );
}

function Highlight({ text, search }: { text: string; search: string }) {
  if (!search) return text;
  return matchRanges(text, search).map((part, index) =>
    part.isMatch ? (
      <mark key={index} className="bg-transparent font-medium text-inherit">
        {part.text}
      </mark>
    ) : (
      <span key={index} className="text-muted-foreground">
        {part.text}
      </span>
    ),
  );
}
