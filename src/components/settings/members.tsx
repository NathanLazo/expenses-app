"use client";

import { Mail, MoreVertical, Send, UserMinus, X } from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "~/components/common/confirm-dialog";
import { CopyButton } from "~/components/common/copy-button";
import { EmailText } from "~/components/common/email-text";
import { ErrorState } from "~/components/common/error-state";
import { MemberAvatar, personName } from "~/components/common/member-avatar";
import { Panel } from "~/components/common/panel";
import { usePeriod } from "~/components/providers/period-provider";
import { InviteForm } from "~/components/settings/invite-form";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Skeleton } from "~/components/ui/skeleton";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { withToasts } from "~/lib/api-errors";
import { civilDaysBetween, civilToday } from "~/lib/civil-date";
import { ASSIGNABLE_ROLES, ROLE_LABELS } from "~/lib/roles";
import { cn } from "~/lib/utils";
import { api, type RouterOutputs } from "~/trpc/react";

type MembersData = NonNullable<RouterOutputs["useMembers"]["getAll"]["result"]>;
type Member = MembersData["members"][number];
type Invitation = MembersData["invitations"][number];
type Role = Invitation["role"];

const ROW_CLASS = "flex min-h-14 items-center gap-3 px-4 py-2";

export function Members() {
  const { canManage, canWrite } = useWorkspace();
  const { data, isLoading, refetch } = api.useMembers.getAll.useQuery();
  const [leaving, setLeaving] = useState<Member | null>(null);

  if (isLoading) return <MembersSkeleton />;

  const result = data?.result;
  if (!result) {
    return (
      <section className="surface">
        <ErrorState onRetry={() => void refetch()} />
      </section>
    );
  }

  const { members, invitations, seats } = result;

  return (
    <>
      <Panel
        title="Personas"
        actions={<SeatMeter joined={members.length} {...seats} />}
      >
        {canManage && canWrite ? (
          <InviteForm seatsLeft={seats.max - seats.used} />
        ) : null}
        <ul className="divide-y border-t">
          {members.map((member) => (
            <MemberRow
              key={member.id}
              member={member}
              pendingCount={invitations.length}
              onRemove={() => setLeaving(member)}
            />
          ))}
        </ul>
        {invitations.length > 0 ? (
          <>
            <h3 className="bg-muted text-muted-foreground border-t px-4 py-2 text-xs font-medium">
              Invitaciones pendientes
            </h3>
            <ul className="divide-y border-t">
              {invitations.map((invitation) => (
                <InvitationRow key={invitation.email} invitation={invitation} />
              ))}
            </ul>
          </>
        ) : null}
      </Panel>

      <RemoveDialog
        member={leaving}
        pendingCount={invitations.length}
        onClose={() => setLeaving(null)}
      />
    </>
  );
}

/** Un trazo por lugar: lleno quien ya entró, a medias quien falta por aceptar. */
function SeatMeter({
  joined,
  used,
  max,
}: {
  joined: number;
  used: number;
  max: number;
}) {
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden className="hidden gap-0.5 @sm:flex">
        {Array.from({ length: max }, (_, index) => (
          <span
            key={index}
            className={cn(
              "h-3 w-1 rounded-full transition-colors duration-200",
              index < joined
                ? "bg-primary"
                : index < used
                  ? "bg-primary/40"
                  : "bg-track",
            )}
          />
        ))}
      </div>
      <p className="text-muted-foreground text-ui tabular-nums">
        {used} de {max} lugares
      </p>
    </div>
  );
}

function MemberRow({
  member,
  pendingCount,
  onRemove,
}: {
  member: Member;
  pendingCount: number;
  onRemove: () => void;
}) {
  const { canManage, isOwner } = useWorkspace();
  const name = personName(member);

  const updateRole = api.useMembers.updateRole.useMutation();
  const changeRole = (role: Role, undoTo?: Role): void => {
    const cancelsInvitations = member.role === "ADMIN" && pendingCount > 0;
    const done = `${name} ahora es ${ROLE_LABELS[role].toLowerCase()}`;

    updateRole.mutate(
      { userId: member.id, role },
      withToasts({
        success: cancelsInvitations
          ? `${done} y se cancelaron las invitaciones pendientes`
          : done,
        error: "No se pudo cambiar el rol",
        // Deshacer no regresaría los enlaces cancelados.
        undo:
          undoTo && !cancelsInvitations ? () => changeRole(undoTo) : undefined,
      }),
    );
  };

  const canChangeRole = isOwner && member.role !== "OWNER";
  const canRemove =
    canChangeRole || (canManage && member.role === "MEMBER" && !member.isYou);

  return (
    <li className={ROW_CLASS}>
      <MemberAvatar person={member} className="size-8" />
      <div className="min-w-0 flex-1">
        <p className="text-ui line-clamp-2 font-medium wrap-anywhere">
          {name}
          {member.isYou ? (
            <span className="text-muted-foreground font-normal"> (tú)</span>
          ) : null}
        </p>
        <p className="text-muted-foreground line-clamp-2 text-xs">
          <span className="@md:hidden">{ROLE_LABELS[member.role]}</span>
          {member.name ? (
            <>
              <span className="@md:hidden">, </span>
              <EmailText>{member.email}</EmailText>
            </>
          ) : null}
        </p>
      </div>
      <p className="text-muted-foreground text-ui hidden shrink-0 @md:block">
        {ROLE_LABELS[member.role]}
      </p>
      {canRemove ? (
        <DropdownMenu>
          <RowMenuTrigger label={`Acciones de ${name}`} />
          <DropdownMenuContent align="end">
            {canChangeRole ? (
              <>
                <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
                  Rol
                </DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={member.role}
                  onValueChange={(role) =>
                    changeRole(role as Role, member.role as Role)
                  }
                >
                  {ASSIGNABLE_ROLES.map((role) => (
                    <DropdownMenuRadioItem key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem variant="destructive" onSelect={onRemove}>
              <UserMinus />
              Quitar del espacio
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : canManage ? (
        <span aria-hidden className="w-6 shrink-0" />
      ) : null}
    </li>
  );
}

function RowMenuTrigger({ label }: { label: string }) {
  return (
    <DropdownMenuTrigger asChild>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground -mr-2 size-8 shrink-0"
        aria-label={label}
      >
        <MoreVertical />
      </Button>
    </DropdownMenuTrigger>
  );
}

function InvitationRow({ invitation }: { invitation: Invitation }) {
  const { canManage, canWrite, isOwner } = useWorkspace();
  const { timeZone } = useAppSettings();
  const { today } = usePeriod();
  const { email, role, url, isExpired, expiresAt } = invitation;
  const days = civilDaysBetween(today, civilToday(timeZone, expiresAt));

  const resend = api.useMembers.invite.useMutation(
    withToasts({
      error: "No se pudo reenviar",
      success: "Invitación renovada",
    }),
  );
  const revoke = api.useMembers.revokeInvitation.useMutation(
    withToasts({
      error: "No se pudo cancelar",
      success: "Invitación cancelada",
    }),
  );
  const isPending = resend.isPending || revoke.isPending;
  const canResend = canWrite && (isOwner || role !== "ADMIN");

  return (
    <li className={cn(ROW_CLASS, revoke.isPending && "opacity-60")}>
      <span
        aria-hidden
        className="border-input text-muted-foreground flex size-8 shrink-0 items-center justify-center rounded-full border border-dashed"
      >
        <Mail className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-ui font-medium">
          <EmailText>{email}</EmailText>
        </p>
        <p className="text-muted-foreground truncate text-xs">
          {ROLE_LABELS[role]},{" "}
          {isExpired
            ? "ya venció"
            : days <= 0
              ? "vence hoy"
              : days === 1
                ? "vence mañana"
                : `vence en ${days} días`}
        </p>
      </div>
      {canManage ? (
        <>
          {isExpired && canResend ? (
            <Button
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={() => resend.mutate({ email, role })}
            >
              Reenviar
            </Button>
          ) : url && !isExpired ? (
            <CopyButton value={url} label="Copiar enlace" />
          ) : null}
          <DropdownMenu>
            <RowMenuTrigger label={`Acciones de la invitación a ${email}`} />
            <DropdownMenuContent align="end">
              {isExpired || !canResend ? null : (
                <DropdownMenuItem
                  disabled={isPending}
                  onSelect={() => resend.mutate({ email, role })}
                >
                  <Send />
                  Reenviar
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                variant="destructive"
                disabled={isPending}
                onSelect={() => revoke.mutate({ email })}
              >
                <X />
                Cancelar invitación
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      ) : null}
    </li>
  );
}

function RemoveDialog({
  member,
  pendingCount,
  onClose,
}: {
  member: Member | null;
  pendingCount: number;
  onClose: () => void;
}) {
  // El diálogo se cierra con una animación: conserva el nombre mientras sale.
  const [last, setLast] = useState(member);
  if (member && member !== last) setLast(member);

  const remove = api.useMembers.remove.useMutation(
    withToasts({
      error: "No se pudo quitar a esa persona",
      success: last
        ? `${personName(last)} ya no está en el espacio`
        : undefined,
      onDone: onClose,
    }),
  );

  return (
    <ConfirmDialog
      open={member !== null}
      onOpenChange={(open) => (open ? undefined : onClose())}
      title={last ? `¿Quitar a ${personName(last)}?` : ""}
      description={
        last?.role === "ADMIN" && pendingCount > 0
          ? "Deja de ver el espacio de inmediato y se cancelan las invitaciones pendientes. Lo que registró se queda."
          : "Deja de ver el espacio de inmediato. Lo que registró se queda."
      }
      confirmLabel="Quitar"
      isPending={remove.isPending}
      onConfirm={() => member && remove.mutate({ userId: member.id })}
      destructive
    />
  );
}

export function MembersSkeleton() {
  return (
    <Panel title="Personas">
      <ul aria-hidden className="divide-y border-t">
        {Array.from({ length: 4 }, (_, index) => (
          <li key={index} className={ROW_CLASS}>
            <Skeleton className="size-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-32" />
              <Skeleton className="h-3 w-44" />
            </div>
            <Skeleton className="h-3.5 w-20" />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
