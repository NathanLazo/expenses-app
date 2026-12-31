"use client";

import {
  Check,
  Ellipsis,
  LogOut,
  Plus,
  type LucideIcon,
  Search,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { MemberAvatar, personName } from "~/components/common/member-avatar";
import { SegmentedControl } from "~/components/common/segmented-control";
import { useExpenseDialog } from "~/components/expenses/expense-dialog-provider";
import { useCommandMenu } from "~/components/layout/command-menu";
import { usePageAction } from "~/components/layout/page-actions";
import { useSignOut } from "~/components/layout/use-sign-out";
import { Button } from "~/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "~/components/ui/sheet";
import { useWorkspaceActions } from "~/components/workspace/use-workspace-actions";
import { WorkspaceMark } from "~/components/workspace/workspace-mark";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { setInputMode } from "~/lib/input-mode";
import { isActiveRoute, MORE_ITEMS, TAB_ITEMS } from "~/lib/navigation";
import { THEMES } from "~/lib/themes";
import { cn } from "~/lib/utils";

const TAB_CLASS =
  "flex h-full w-full min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[0.6875rem] font-medium transition-colors duration-150 outline-none active:text-foreground focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/50";

/**
 * Barra inferior del teléfono. El botón central ejecuta la acción principal de
 * la página donde estés; lo que no cabe vive en "Más".
 */
export function MobileBar() {
  const pathname = usePathname();
  const action = usePageAction();
  const { openCreate } = useExpenseDialog();

  const tab = (item: { href: string; title: string; icon: LucideIcon }) => {
    const isActive = isActiveRoute(item.href, pathname);
    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch
        aria-current={isActive ? "page" : undefined}
        className={cn(
          TAB_CLASS,
          isActive ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <item.icon className="size-5" />
        {item.title}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Secciones"
      className="tab-bar px-safe pb-safe fixed inset-x-0 bottom-0 z-40 border-t md:hidden"
    >
      <div className="grid h-14 grid-cols-5 items-center px-2">
        {TAB_ITEMS.start.map(tab)}
        <button
          type="button"
          onClick={() => (action ? action.onSelect() : openCreate())}
          aria-label={action?.label ?? "Nuevo gasto"}
          className="bg-primary text-primary-foreground focus-visible:ring-ring/50 relative mx-auto flex h-10 w-12 items-center justify-center rounded-md transition-transform duration-150 ease-out outline-none after:absolute after:-inset-2 focus-visible:ring-[3px] active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
        >
          <Plus className="size-5" />
        </button>
        {TAB_ITEMS.end.map(tab)}
        <MoreSheet />
      </div>
    </nav>
  );
}

const ROW_CLASS =
  "flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left transition-colors duration-150 outline-none active:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50";

function MoreSheet() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { user, workspace, workspaces } = useWorkspace();
  const { switchTo, isPending } = useWorkspaceActions();
  const { openMenu } = useCommandMenu();
  const { theme, setTheme } = useTheme();
  const { signOut, isPending: isLeaving } = useSignOut();

  const close = () => setOpen(false);
  const isActive = MORE_ITEMS.some((item) =>
    isActiveRoute(item.href, pathname),
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={cn(
          TAB_CLASS,
          isActive ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <Ellipsis className="size-5" />
        Más
      </SheetTrigger>
      <SheetContent
        side="bottom"
        className="pb-safe max-h-[88svh] gap-0 rounded-t-xl"
      >
        <SheetHeader className="flex-row items-center gap-3 px-4 py-3 pr-12">
          <WorkspaceMark name={workspace.name} />
          <div className="min-w-0">
            <SheetTitle className="text-title truncate font-medium">
              {workspace.name}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Más secciones, espacios y cuenta
            </SheetDescription>
          </div>
        </SheetHeader>

        <div className="space-y-2 overflow-y-auto px-2 pb-4">
          <div className="border-b pb-2">
            <button
              type="button"
              className={ROW_CLASS}
              onClick={() => {
                setInputMode("relay");
                close();
                openMenu();
              }}
            >
              <Search className="text-muted-foreground size-5" />
              Buscar
            </button>
            {MORE_ITEMS.map((item) => {
              const isCurrent = isActiveRoute(item.href, pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  aria-current={isCurrent ? "page" : undefined}
                  className={cn(
                    ROW_CLASS,
                    isCurrent && "bg-accent font-medium",
                  )}
                >
                  <item.icon className="text-muted-foreground size-5" />
                  {item.title}
                </Link>
              );
            })}
          </div>

          {workspaces.length > 1 ? (
            <div role="group" aria-label="Espacios" className="border-b pb-2">
              {workspaces.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isPending}
                  aria-pressed={item.id === workspace.id}
                  className={ROW_CLASS}
                  onClick={() =>
                    item.id === workspace.id ? close() : switchTo(item.id)
                  }
                >
                  <WorkspaceMark name={item.name} className="size-6 text-xs" />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.id === workspace.id ? (
                    <Check className="size-4" />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}

          <div className="space-y-3 px-3 pt-2">
            <SegmentedControl
              label="Tema"
              value={(theme ?? "system") as (typeof THEMES)[number]["value"]}
              onValueChange={setTheme}
              options={THEMES}
              className="grid h-10 w-full"
            />
            <div className="flex items-center gap-3">
              <Link
                href="/settings/account"
                onClick={close}
                className="active:bg-accent focus-visible:ring-ring/50 -ml-1 flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 transition-colors duration-150 outline-none focus-visible:ring-[3px]"
              >
                <MemberAvatar person={user} className="size-9" />
                <span className="grid min-w-0 flex-1">
                  <span className="sr-only">Tu cuenta: </span>
                  <span className="text-ui truncate font-medium">
                    {personName(user)}
                  </span>
                  {user.name ? (
                    <span className="text-muted-foreground truncate text-xs">
                      {user.email}
                    </span>
                  ) : null}
                </span>
              </Link>
              <Button
                variant="outline"
                size="sm"
                disabled={isLeaving}
                onClick={signOut}
              >
                <LogOut />
                Salir
              </Button>
            </div>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
