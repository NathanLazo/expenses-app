"use client";

import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";

import { Panel } from "~/components/common/panel";
import { SegmentedControl } from "~/components/common/segmented-control";
import { MoneyInput } from "~/components/forms/money-input";
import { usePeriod } from "~/components/providers/period-provider";
import { LeaveOrDelete } from "~/components/settings/leave-or-delete";
import {
  SettingRow,
  SettingRowSkeleton,
} from "~/components/settings/setting-row";
import { useDraft } from "~/hooks/use-draft";
import { useSaveSettings } from "~/components/settings/use-save-settings";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useWorkspace } from "~/components/workspace/workspace-provider";
import { useAppSettings } from "~/hooks/use-app-settings";
import { amountField, amountToText, parseAmount } from "~/lib/amount";
import { buildCycleSeries } from "~/lib/cycles";
import { CURRENCIES, formatLongRange } from "~/lib/format";
import { THEMES } from "~/lib/themes";
import { deviceTimeZone, timeZoneCity } from "~/lib/time-zone";

const CYCLE_DAYS = Array.from({ length: 28 }, (_, index) => index + 1);

/** En modo lectura el espacio tampoco se configura. */
function useCanEdit() {
  const { canManage, canWrite } = useWorkspace();
  return canManage && canWrite;
}

export function GeneralSettings() {
  const { canManage } = useWorkspace();

  return (
    <>
      <Panel
        title="Espacio"
        footer={
          canManage
            ? undefined
            : "Sólo la cuenta dueña y los administradores pueden cambiarlo."
        }
      >
        <div className="divide-y border-t">
          <NameSetting />
          <CurrencySetting />
          <CycleSetting />
          <BudgetSetting />
          <TimeZoneSetting />
        </div>
      </Panel>

      <Panel title="Este dispositivo">
        <div className="border-t">
          <ThemeSetting />
        </div>
      </Panel>

      <LeaveOrDelete />
    </>
  );
}

/** Lo que se ve en lugar del campo cuando no se puede cambiar. */
function ReadOnlyValue({ children }: { children: React.ReactNode }) {
  return <p className="text-ui font-medium @2xl:text-right">{children}</p>;
}

function FieldError({ id, children }: { id: string; children: string | null }) {
  return children ? (
    <p id={id} role="alert" className="text-destructive text-ui mt-2">
      {children}
    </p>
  ) : null;
}

function NameSetting() {
  const id = useId();
  const { workspace } = useWorkspace();
  const canEdit = useCanEdit();
  const { rename } = useSaveSettings();
  const { error, onValueChange, ...field } = useDraft(
    workspace.name,
    (text) => {
      const name = text.trim();
      if (!name) return "Ponle un nombre al espacio";
      if (name !== workspace.name) void rename(name);
      return null;
    },
  );

  return (
    <SettingRow label="Nombre" htmlFor={canEdit ? id : undefined}>
      {canEdit ? (
        <>
          <Input
            id={id}
            maxLength={40}
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => onValueChange(event.target.value)}
            {...field}
          />
          <FieldError id={`${id}-error`}>{error}</FieldError>
        </>
      ) : (
        <ReadOnlyValue>{workspace.name}</ReadOnlyValue>
      )}
    </SettingRow>
  );
}

function CurrencySetting() {
  const id = useId();
  const canEdit = useCanEdit();
  const { currency } = useAppSettings();
  const { save } = useSaveSettings();
  const label =
    CURRENCIES.find(({ value }) => value === currency)?.label ?? currency;

  return (
    <SettingRow
      label="Moneda"
      description="Cambia cómo se escriben los montos, no los convierte."
      htmlFor={canEdit ? id : undefined}
      descriptionId={`${id}-ayuda`}
    >
      {canEdit ? (
        <Select
          value={currency}
          onValueChange={(value) =>
            void save({ currency: value }, "Moneda guardada")
          }
        >
          <SelectTrigger
            id={id}
            aria-describedby={`${id}-ayuda`}
            className="w-full"
          >
            <SelectValue>{label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {CURRENCIES.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <ReadOnlyValue>{label}</ReadOnlyValue>
      )}
    </SettingRow>
  );
}

function CycleSetting() {
  const id = useId();
  const canEdit = useCanEdit();
  const { cycleStartDay, timeZone } = useAppSettings();
  const { today } = usePeriod();
  const { save } = useSaveSettings();
  const [cycle] = buildCycleSeries(cycleStartDay, {
    count: 1,
    timeZone,
    today,
  });

  return (
    <SettingRow
      label="Inicio del periodo"
      description={
        cycle
          ? `Ahora va del ${formatLongRange(cycle.startsOn, cycle.endsOn)}.`
          : undefined
      }
      htmlFor={canEdit ? id : undefined}
      descriptionId={`${id}-ayuda`}
    >
      {canEdit ? (
        <Select
          value={String(cycleStartDay)}
          onValueChange={(value) =>
            void save({ cycleStartDay: Number(value) }, "Periodo guardado")
          }
        >
          <SelectTrigger
            id={id}
            aria-describedby={`${id}-ayuda`}
            className="w-full"
          >
            <SelectValue>Día {cycleStartDay}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {CYCLE_DAYS.map((day) => (
              <SelectItem key={day} value={String(day)}>
                Día {day}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <ReadOnlyValue>Día {cycleStartDay}</ReadOnlyValue>
      )}
    </SettingRow>
  );
}

function BudgetSetting() {
  const id = useId();
  const canEdit = useCanEdit();
  const { monthlyBudget, currency, formatAmount } = useAppSettings();
  const { totalDays } = usePeriod();
  const { save } = useSaveSettings();
  const { error, ...field } = useDraft(
    amountToText(monthlyBudget, currency),
    (text) => {
      const check = amountField(currency).safeParse(text);
      if (!check.success) return check.error.issues[0]?.message ?? null;

      const amount = parseAmount(text, currency) ?? 0;
      const next = amount > 0 ? amount : null;
      if (next !== monthlyBudget) {
        void save(
          { monthlyBudget: next },
          next ? "Presupuesto guardado" : "Quitaste el presupuesto",
        );
      }
      return null;
    },
  );

  return (
    <SettingRow
      label="Presupuesto del periodo"
      description={
        monthlyBudget
          ? `Son ${formatAmount(monthlyBudget / totalDays)} al día.`
          : "Vacío, no hay límite contra el cual comparar."
      }
      htmlFor={canEdit ? id : undefined}
      descriptionId={`${id}-ayuda`}
    >
      {canEdit ? (
        <>
          <MoneyInput
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : `${id}-ayuda`}
            {...field}
          />
          <FieldError id={`${id}-error`}>{error}</FieldError>
        </>
      ) : (
        <ReadOnlyValue>
          {monthlyBudget ? formatAmount(monthlyBudget) : "Sin límite"}
        </ReadOnlyValue>
      )}
    </SettingRow>
  );
}

function TimeZoneSetting() {
  const canEdit = useCanEdit();
  const { timeZone } = useAppSettings();
  const { save } = useSaveSettings();
  const [device, setDevice] = useState<string | null>(null);

  // Sólo se conoce en el navegador; leerla al renderizar rompería la
  // hidratación.
  useEffect(() => setDevice(deviceTimeZone()), []);

  const canAdopt = canEdit && device !== null && device !== timeZone;

  return (
    <SettingRow
      label="Zona horaria"
      description="Decide en qué día cae cada movimiento."
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 @2xl:justify-end">
        <p className="text-ui font-medium">
          {timeZone ? timeZoneCity(timeZone) : "La de cada dispositivo"}
        </p>
        {canAdopt ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void save({ timeZone: device }, "Zona horaria guardada")
            }
          >
            Usar {timeZoneCity(device)}
          </Button>
        ) : null}
      </div>
    </SettingRow>
  );
}

function ThemeSetting() {
  const { theme, setTheme } = useTheme();
  const [isMounted, setIsMounted] = useState(false);

  // El tema elegido sólo se conoce en el navegador.
  useEffect(() => setIsMounted(true), []);

  return (
    <SettingRow
      label="Tema"
      description="Sistema sigue lo que tengas en tu dispositivo."
    >
      <SegmentedControl
        label="Tema"
        options={THEMES.map(({ value, label }) => ({ value, label }))}
        value={(isMounted ? (theme ?? "system") : "") as "system"}
        onValueChange={setTheme}
        className="grid"
      />
    </SettingRow>
  );
}

export function GeneralSettingsSkeleton() {
  return (
    <Panel title="Espacio">
      <div className="divide-y border-t">
        {Array.from({ length: 5 }, (_, index) => (
          <SettingRowSkeleton key={index} />
        ))}
      </div>
    </Panel>
  );
}
