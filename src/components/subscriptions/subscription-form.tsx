"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Plus } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { SegmentedControl } from "~/components/common/segmented-control";
import { CategoryPicker } from "~/components/forms/category-picker";
import { CHIP_CLASS } from "~/components/forms/chip";
import { CountStepper } from "~/components/forms/count-stepper";
import { DateField } from "~/components/forms/date-field";
import { MoneyInput } from "~/components/forms/money-input";
import { Button } from "~/components/ui/button";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { ModalBody, ModalFooter } from "~/components/ui/responsive-modal";
import { Switch } from "~/components/ui/switch";
import { Textarea } from "~/components/ui/textarea";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import { amountField, amountToText, parseAmount } from "~/lib/amount";
import type { CategoryWithStats, Subscription } from "~/lib/api-types";
import { addCivilDays, type CivilDate } from "~/lib/civil-date";
import { formatDayLabel } from "~/lib/format";
import { ivaIncludedIn } from "~/lib/income";
import {
  occurrencesBetween,
  RECURRENCE_UNITS,
  type RecurrenceUnit,
} from "~/lib/recurring";
import { MAX_REMINDERS, REMINDER_OPTIONS } from "~/lib/subscriptions";
import { cn } from "~/lib/utils";

const MAX_EVERY = 24;
/** Hasta dónde se puede fechar el primer cobro hacia atrás. */
const MAX_BACKFILL_DAYS = 365;

const UNIT_NAMES: Record<RecurrenceUnit, { one: string; many: string }> = {
  WEEK: { one: "Semana", many: "Semanas" },
  MONTH: { one: "Mes", many: "Meses" },
  YEAR: { one: "Año", many: "Años" },
};

const subscriptionSchema = (currency: string) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .min(1, "Escribe un nombre")
        .max(60, "Máximo 60 caracteres"),
      amount: amountField(currency, { isRequired: true }),
      iva: amountField(currency),
      categoryId: z.string().min(1, "Elige una categoría"),
      unit: z.enum(RECURRENCE_UNITS),
      every: z.number(),
      on: z.string(),
      notes: z.string().trim().max(200, "Máximo 200 caracteres"),
      daysBefore: z.array(z.number()),
      byEmail: z.boolean(),
    })
    .superRefine((values, ctx) => {
      const iva = parseAmount(values.iva, currency);
      const amount = parseAmount(values.amount, currency);
      if (iva && amount && iva >= amount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["iva"],
          message: "El IVA va incluido en el monto: no puede ser mayor",
        });
      }
    });

type SubscriptionFormValues = z.infer<ReturnType<typeof subscriptionSchema>>;

export type SubscriptionSubmitValues = {
  name: string;
  amount: number;
  iva: number | null;
  categoryId: string;
  unit: RecurrenceUnit;
  every: number;
  notes: string | null;
  /** El primer cobro al dar de alta; el próximo al editar. */
  on: CivilDate;
  reminder: { daysBefore: number[]; byEmail: boolean } | null;
};

/** Lo que ya se sabe de una suscripción nueva al abrir el formulario. */
export type SubscriptionDraft = {
  name?: string;
  amount?: number;
  categoryId?: string;
  on?: CivilDate;
};

type SubscriptionFormProps = {
  categories: CategoryWithStats[];
  /** La que se edita; sin ella, es una nueva. */
  subscription?: Subscription;
  draft?: SubscriptionDraft;
  /** `off` cuando el servidor no tiene credenciales de Google. */
  calendar: "off" | "disconnected" | "connected";
  onSubmit: (values: SubscriptionSubmitValues) => void;
  onCancel: () => void;
  isPending?: boolean;
};

export function SubscriptionForm({
  categories,
  subscription,
  draft,
  calendar,
  onSubmit,
  onCancel,
  isPending,
}: SubscriptionFormProps) {
  const { currency, timeZone, formatAmount } = useAppSettings();
  const today = useToday(timeZone);
  const emailSwitch = useId();

  const [hasIva, setHasIva] = useState((subscription?.iva ?? null) !== null);
  const [hasNotes, setHasNotes] = useState(Boolean(subscription?.notes));

  const schema = useMemo(() => subscriptionSchema(currency), [currency]);
  const form = useForm<SubscriptionFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: subscription?.name ?? draft?.name ?? "",
      amount: amountToText(subscription?.amount ?? draft?.amount, currency),
      iva: amountToText(subscription?.iva, currency),
      categoryId: subscription?.category.id ?? draft?.categoryId ?? "",
      unit: subscription?.unit ?? "MONTH",
      every: subscription?.every ?? 1,
      on: subscription?.nextOn ?? draft?.on ?? today,
      notes: subscription?.notes ?? "",
      daysBefore: subscription?.reminder?.daysBefore ?? [],
      byEmail: subscription?.reminder?.byEmail ?? false,
    },
  });

  const amount = parseAmount(form.watch("amount"), currency) ?? 0;
  const [unit, every, on, daysBefore] = form.watch([
    "unit",
    "every",
    "on",
    "daysBefore",
  ]);

  const handleSubmit = form.handleSubmit((values) =>
    onSubmit({
      name: values.name.trim(),
      amount: parseAmount(values.amount, currency) ?? 0,
      iva: parseAmount(values.iva, currency),
      categoryId: values.categoryId,
      unit: values.unit,
      every: values.every,
      notes: values.notes.trim() || null,
      on: values.on,
      reminder:
        values.daysBefore.length > 0
          ? { daysBefore: values.daysBefore, byEmail: values.byEmail }
          : null,
    }),
  );

  const toggleReminder = (days: number) =>
    form.setValue(
      "daysBefore",
      daysBefore.includes(days)
        ? daysBefore.filter((value) => value !== days)
        : [...daysBefore, days],
      { shouldDirty: true },
    );

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem className="min-w-0 content-start">
                  <FormLabel>Nombre</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      placeholder="Netflix"
                      autoComplete="off"
                      autoFocus={!subscription && !draft?.name}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="amount"
              render={({ field: { onChange, ...field } }) => (
                <FormItem className="min-w-0 content-start">
                  <FormLabel>Monto de cada cobro</FormLabel>
                  <FormControl>
                    <MoneyInput
                      {...field}
                      autoFocus={!subscription && Boolean(draft?.name)}
                      onValueChange={onChange}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <div className="grid gap-2">
            <Label asChild>
              <span>Se cobra cada</span>
            </Label>
            <div className="flex items-center gap-2">
              <CountStepper
                label="Cada cuánto se cobra"
                value={every}
                onValueChange={(value) => form.setValue("every", value)}
                max={MAX_EVERY}
              />
              <SegmentedControl
                label="Unidad"
                className="h-9 min-w-0 flex-1"
                options={RECURRENCE_UNITS.map((value) => ({
                  value,
                  label: UNIT_NAMES[value][every === 1 ? "one" : "many"],
                }))}
                value={unit}
                onValueChange={(value) => form.setValue("unit", value)}
              />
            </div>
          </div>

          <FormField
            control={form.control}
            name="on"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {subscription ? "Próximo cobro" : "Primer cobro"}
                </FormLabel>
                <FormControl>
                  <DateField
                    value={field.value}
                    onValueChange={field.onChange}
                    min={
                      subscription
                        ? today
                        : addCivilDays(today, -MAX_BACKFILL_DAYS)
                    }
                  />
                </FormControl>
                <FormDescription>
                  {subscription
                    ? "Los cobros ya registrados se quedan como están."
                    : describeFirstCharge({ unit, every, anchorOn: on }, today)}
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="categoryId"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="suscripcion-categoria" htmlFor={undefined}>
                  Categoría
                </FormLabel>
                <FormControl>
                  <CategoryPicker
                    aria-labelledby="suscripcion-categoria"
                    categories={categories}
                    value={field.value}
                    onValueChange={field.onChange}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {calendar !== "off" ? (
            <fieldset className="space-y-2">
              <legend className="text-sm leading-none font-medium">
                Aviso en Google Calendar
              </legend>
              <div className="flex flex-wrap gap-2">
                {REMINDER_OPTIONS.map(({ days, label }) => {
                  const isOn = daysBefore.includes(days);
                  return (
                    <button
                      key={days}
                      type="button"
                      aria-pressed={isOn}
                      disabled={!isOn && daysBefore.length >= MAX_REMINDERS}
                      onClick={() => toggleReminder(days)}
                      className={cn(
                        CHIP_CLASS,
                        isOn
                          ? "bg-accent border-ring font-medium"
                          : "hover:bg-accent/50",
                      )}
                    >
                      {isOn ? <Check aria-hidden className="size-3.5" /> : null}
                      {label}
                    </button>
                  );
                })}
              </div>
              {daysBefore.length > 0 ? (
                <div className="flex items-center gap-2 pt-1">
                  <Switch
                    id={emailSwitch}
                    checked={form.watch("byEmail")}
                    onCheckedChange={(value) => form.setValue("byEmail", value)}
                  />
                  <Label htmlFor={emailSwitch} className="font-normal">
                    Avisarme también por correo
                  </Label>
                </div>
              ) : null}
              <p className="text-muted-foreground text-sm">
                {daysBefore.length > 0 && calendar === "disconnected"
                  ? "Se guarda ahora y empieza a avisarte cuando conectes tu calendario."
                  : "Sólo para ti: cada persona del espacio elige los suyos. Hasta dos."}
              </p>
            </fieldset>
          ) : null}

          {hasIva ? (
            <FormField
              control={form.control}
              name="iva"
              render={({ field: { onChange, ...field } }) => (
                <FormItem>
                  <FormLabel>IVA acreditable</FormLabel>
                  <FormControl>
                    <MoneyInput
                      {...field}
                      autoFocus={!subscription}
                      onValueChange={onChange}
                      action={
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="h-7 shrink-0 px-2 text-xs"
                          disabled={amount === 0}
                          onClick={() =>
                            onChange(
                              amountToText(ivaIncludedIn(amount), currency),
                            )
                          }
                        >
                          Calcular 16%
                        </Button>
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    Va incluido en el monto y se copia a cada gasto.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          {hasNotes ? (
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nota</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={2}
                      autoFocus={!subscription}
                      className="resize-none"
                      placeholder="Con qué tarjeta se paga, quién la usa"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          ) : null}

          {!hasIva || !hasNotes ? (
            <div className="-mt-2 -ml-2.5 flex flex-wrap">
              {!hasIva ? (
                <AddFieldButton onClick={() => setHasIva(true)}>
                  Agregar IVA
                </AddFieldButton>
              ) : null}
              {!hasNotes ? (
                <AddFieldButton onClick={() => setHasNotes(true)}>
                  Agregar nota
                </AddFieldButton>
              ) : null}
            </div>
          ) : null}

          {subscription && subscription.charged.count > 0 ? (
            <p className="text-muted-foreground border-t pt-4 text-sm tabular-nums">
              {subscription.charged.count === 1
                ? "Lleva 1 cobro registrado"
                : `Lleva ${subscription.charged.count} cobros registrados`}{" "}
              por {formatAmount(subscription.charged.total)}.
            </p>
          ) : null}
        </ModalBody>

        <ModalFooter>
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
            disabled={isPending}
          >
            {subscription ? "Guardar cambios" : "Registrar suscripción"}
          </Button>
        </ModalFooter>
      </form>
    </Form>
  );
}

function AddFieldButton(props: React.ComponentProps<typeof Button>) {
  const { children, ...rest } = props;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="text-muted-foreground font-normal"
      {...rest}
    >
      <Plus />
      {children}
    </Button>
  );
}

/** Un primer cobro en el pasado crea gastos: se dice cuántos antes de guardar. */
function describeFirstCharge(
  rule: { unit: RecurrenceUnit; every: number; anchorOn: CivilDate },
  today: CivilDate,
) {
  const past = occurrencesBetween(rule, rule.anchorOn, addCivilDays(today, 1));
  if (past.length === 0) return "Ese día se registra solo como gasto.";
  if (past.length === 1) {
    return rule.anchorOn === today
      ? "El cobro de hoy se registra como gasto al guardar."
      : "Ese cobro ya pasó: se registra como gasto al guardar.";
  }
  return `Al guardar se registran ${past.length} gastos, desde ${formatDayLabel(rule.anchorOn, today).toLowerCase()} hasta hoy.`;
}
