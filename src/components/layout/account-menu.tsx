"use client";

import { ChevronsUpDown, Keyboard, LogOut, UserRound } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";

import { MemberAvatar, personName } from "~/components/common/member-avatar";
import { useCommandMenu } from "~/components/layout/command-menu";
import { useSignOut } from "~/components/layout/use-sign-out";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { THEMES } from "~/lib/themes";

/** Cuenta de la persona, al pie del menú lateral. */
export function AccountMenu() {
  const { user } = useWorkspace();
  const { theme, setTheme } = useTheme();
  const { openShortcuts } = useCommandMenu();
  const { signOut, isPending } = useSignOut();

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent"
              aria-label={`Cuenta de ${personName(user)}`}
            >
              <MemberAvatar person={user} className="size-8" />
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="text-ui truncate font-medium">
                  {personName(user)}
                </span>
                {user.name ? (
                  <span className="text-muted-foreground truncate text-xs">
                    {user.email}
                  </span>
                ) : null}
              </span>
              <ChevronsUpDown className="text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            side="top"
            align="start"
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56"
          >
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              Tema
            </DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
              {THEMES.map((option) => (
                <DropdownMenuRadioItem key={option.value} value={option.value}>
                  {option.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings/account">
                <UserRound />
                Tu cuenta
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={openShortcuts}>
              <Keyboard />
              Atajos de teclado
              <DropdownMenuShortcut>?</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isPending} onSelect={signOut}>
              <LogOut />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
