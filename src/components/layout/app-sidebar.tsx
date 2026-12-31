"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Kbd, useModKey } from "~/components/common/kbd";
import { AccountMenu } from "~/components/layout/account-menu";
import { useCommandMenu } from "~/components/layout/command-menu";
import { PlanNotice } from "~/components/layout/plan-notice";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "~/components/ui/sidebar";
import { WorkspaceMenu } from "~/components/workspace/workspace-menu";
import { isActiveRoute, NAV_GROUPS } from "~/lib/navigation";

export function AppSidebar() {
  const pathname = usePathname();
  const { openMenu } = useCommandMenu();
  const mod = useModKey();

  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      className="left-[env(safe-area-inset-left,0px)] z-30"
    >
      <SidebarHeader className="px-0 pt-0">
        <WorkspaceMenu />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={openMenu}
              tooltip="Buscar"
              className="text-ui text-muted-foreground"
            >
              <Search />
              <span>Buscar</span>
              <span
                aria-hidden
                className="ml-auto flex gap-0.5 group-data-[collapsible=icon]:hidden"
              >
                <Kbd>{mod}</Kbd>
                <Kbd>K</Kbd>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-4">
        <nav aria-label="Secciones" className="flex flex-col gap-4">
          {NAV_GROUPS.map((items) => (
            <SidebarGroup key={items[0]?.href} className="p-0">
              <SidebarMenu className="gap-px">
                {items.map((item) => {
                  const isActive = isActiveRoute(item.href, pathname);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        asChild
                        isActive={isActive}
                        tooltip={item.title}
                        className="text-ui data-[active=false]:text-muted-foreground"
                      >
                        <Link
                          href={item.href}
                          prefetch
                          aria-current={isActive ? "page" : undefined}
                        >
                          <item.icon />
                          <span>{item.title}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="px-0 pb-0">
        <PlanNotice />
        <AccountMenu />
      </SidebarFooter>
    </Sidebar>
  );
}
