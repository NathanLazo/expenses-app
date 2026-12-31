"use client";

import { Check, ChevronsUpDown, Plus, UserPlus } from "lucide-react";
import Link from "next/link";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { useWorkspaceActions } from "~/components/workspace/use-workspace-actions";
import { WorkspaceMark } from "~/components/workspace/workspace-mark";
import { useWorkspace } from "~/components/workspace/workspace-provider";

const members = (count: number) =>
  count === 1 ? "Sólo tú" : `${count} personas`;

/** Espacio activo y cambio de espacio, arriba del menú lateral. */
export function WorkspaceMenu() {
  const { workspace, workspaces, invitations, canManage } = useWorkspace();
  const { switchTo, join, isPending } = useWorkspaceActions();
  const current = workspaces.find(({ id }) => id === workspace.id);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent"
              aria-label={`Espacio ${workspace.name}. Cambiar de espacio`}
            >
              <WorkspaceMark name={workspace.name} />
              <span className="grid min-w-0 flex-1 leading-tight">
                <span className="text-title truncate font-medium">
                  {workspace.name}
                </span>
                <span className="text-muted-foreground truncate text-xs">
                  {invitations.length > 0
                    ? "Tienes una invitación"
                    : members(current?.memberCount ?? 1)}
                </span>
              </span>
              <ChevronsUpDown className="text-muted-foreground" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-(--radix-dropdown-menu-trigger-width) min-w-60"
          >
            {workspaces.map((item) => (
              <DropdownMenuItem
                key={item.id}
                disabled={isPending}
                onSelect={() => {
                  if (item.id !== workspace.id) switchTo(item.id);
                }}
              >
                <WorkspaceMark name={item.name} className="size-6 text-xs" />
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                {item.id === workspace.id ? (
                  <>
                    <Check className="text-foreground" />
                    <span className="sr-only">Espacio actual</span>
                  </>
                ) : null}
              </DropdownMenuItem>
            ))}

            {invitations.length > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
                  Invitaciones
                </DropdownMenuLabel>
                {invitations.map((invitation) => (
                  <DropdownMenuItem
                    key={invitation.id}
                    disabled={isPending}
                    onSelect={() => join(invitation.id)}
                  >
                    <WorkspaceMark
                      name={invitation.workspaceName}
                      className="size-6 text-xs"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {invitation.workspaceName}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      Unirme
                    </span>
                  </DropdownMenuItem>
                ))}
              </>
            ) : null}

            <DropdownMenuSeparator />
            {canManage ? (
              <DropdownMenuItem asChild>
                <Link href="/settings/members">
                  <UserPlus />
                  Invitar personas
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem asChild>
              <Link href="/onboarding?nuevo=1">
                <Plus />
                Nuevo espacio
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
