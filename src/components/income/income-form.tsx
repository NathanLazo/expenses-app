"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { IncomeKind, PaymentMethod } from "@prisma/client";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { MoneyFigure } from "~/components/common/money";
import {
  ReceiptField,
  useDiscardReceipt,
} from "~/components/expenses/receipt-field";
import { ReceiptViewer } from "~/components/expenses/receipt-viewer";
import { AddFieldButton } from "~/components/forms/add-field-button";
import { amountField } from "~/components/forms/amount-field";
import { CHIP_CLASS } from "~/components/forms/chip";
import { DateField } from "~/components/forms/date-field";
import { FormFooter } from "~/components/forms/form-footer";
import { MoneyInput } from "~/components/forms/money-input";
import { ToggleChip } from "~/components/forms/toggle-chip";
import { ClientPicker } from "~/components/income/client-picker";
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
import { ModalBody } from "~/components/ui/responsive-modal";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useAppSettings } from "~/hooks/use-app-settings";
import { useToday } from "~/hooks/use-today";
import { amountToText, parseAmount } from "~/lib/amount";
import type { ClientWithTotals } from "~/lib/api-types";
import { civilMoment, civilToday } from "~/lib/civil-date";
import {
  getIncomeTotals,
  INCOME_KIND_LABELS,
  INCOME_KINDS,
  ISR_RETENTION_RATE,
  IVA_RATE,
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  roundToCents,
} from "~/lib/income";
import { includesWords } from "~/lib/search-match";
import { cn } from "~/lib/utils";

/** Radix no admite una opción con valor vacío. */
const NO_METHOD = "sin-registrar";

const MAX_PROJECT_CHIPS = 4;

const TAXES = {
  iva: {
    name: "IVA",
    label: "IVA trasladado",
    rate: IVA_RATE,
    percent: "16%",
  },
  isr: {
    name: "Retención de ISR",
    label: "ISR retenido",
    rate: ISR_RETENTION_RATE,
    percent: "10%",
  },
} as const;

type Tax = keyof typeof TAXES;

/** `auto` sigue al monto; `manual` se queda con lo que se escribió. */
type TaxMode = "off" | "auto" | "manual";

const incomeFormSchema = (currency: string) =>
  z
    .object({
      amount: amountField(currency, { isRequired: true }),
      iva: amountField(currency),
      isr: amountField(currency),
      clientId: z.string().nullable(),
      description: z.string().trim().max(200, "Máximo 200 caracteres"),
      on: z.string(),
      image: z.string().url().nullable(),
      kind: z.enum(INCOME_KINDS as [IncomeKind, ...IncomeKind[]]),
      paymentMethod: z
        .enum(PAYMENT_METHODS as [PaymentMethod, ...PaymentMethod[]])
        .nullable(),
      project: z.string().trim().max(60, "Máximo 60 caracteres"),
    })
    .superRefine((values, ctx) => {
      const { invoiced, isr } = getIncomeTotals({
        amount: parseAmount(values.amount, currency) ?? 0,
        iva: parseAmount(values.iva, currency),
        isr: parseAmount(values.isr, currency),
      });
      if (invoiced > 0 && isr > invoiced) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["isr"],
          message: "No puede ser mayor a lo facturado",
        });
      }
    });

type IncomeFormValues = z.infer<ReturnType<typeof incomeFormSchema>>;

export type IncomeSubmitValues = {
  amount: number;
  iva: number | null;
  isr: number | null;
  description: string | null;
  date: Date;
  image: string | null;
  clientId: string | null;
  kind: IncomeKind;
  project: string | null;
  paymentMethod: PaymentMethod | null;
};

/** Lo que ya se sabe de un ingreso nuevo al abrir el formulario. */
export type IncomeDraft = Partial<Omit<IncomeSubmitValues, "date" | "image">>;

type IncomeFormProps = {
  clients: ClientWithTotals[];
  onCreateClient: (name: string) => Promise<string | null>;
  /** Proyectos ya usados, del más reciente al más viejo. */
  projects: { name: string; clientId: string | null }[];
  /** El ingreso que se edita; sin él, es uno nuevo. */
  income?: IncomeSubmitValues;
  draft?: IncomeDraft;
  onSubmit: (values: IncomeSubmitValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
  isPending?: boolean;
};

export function IncomeForm({
  clients,
  onCreateClient,
  projects,
  income,
  draft,
  onSubmit,
  onCancel,
  onDelete,
  isPending,
}: IncomeFormProps) {
  const { currency, timeZone } = useAppSettings();
  const today = useToday(timeZone);
  const initial = income ?? draft;

  const [isUploading, setIsUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [hasDetails, setHasDetails] = useState(
    Boolean(
      initial?.project ??
        initial?.paymentMethod ??
        (initial?.kind && initial.kind !== "OTRO"),
    ),
  );

  const taxText = (tax: Tax, amount: number | null) =>
    amount
      ? amountToText(roundToCents(amount * TAXES[tax].rate), currency)
      : "";

  const [modes, setModes] = useState<Record<Tax, TaxMode>>(() => {
    const modeOf = (tax: Tax): TaxMode => {
      const saved = initial?.[tax] ?? null;
      if (saved === null) return "off";
      return amountToText(saved, currency) ===
        taxText(tax, initial?.amount ?? null)
        ? "auto"
        : "manual";
    };
    return { iva: modeOf("iva"), isr: modeOf("isr") };
  });

  const schema = useMemo(() => incomeFormSchema(currency), [currency]);
  const form = useForm<IncomeFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: amountToText(initial?.amount, currency),
      iva: amountToText(initial?.iva, currency),
      isr: amountToText(initial?.isr, currency),
      clientId: initial?.clientId ?? null,
      description: initial?.description ?? "",
      on: income ? civilToday(timeZone, income.date) : today,
      image: income?.image ?? null,
      kind: initial?.kind ?? "OTRO",
      paymentMethod: initial?.paymentMethod ?? null,
      project: initial?.project ?? "",
    },
  });

  const discardReceipt = useDiscardReceipt();

  /** La factura subida a un ingreso que no se guardó no le sirve a nadie. */
  const handleCancel = () => {
    const current = form.getValues("image");
    if (current && current !== income?.image) discardReceipt(current);
    onCancel();
  };

  const totals = getIncomeTotals({
    amount: parseAmount(form.watch("amount"), currency) ?? 0,
    iva: parseAmount(form.watch("iva"), currency),
    isr: parseAmount(form.watch("isr"), currency),
  });
  const hasTaxes = modes.iva !== "off" || modes.isr !== "off";

  const setTax = (tax: Tax, mode: TaxMode) => {
    setModes((current) => ({ ...current, [tax]: mode }));
    if (mode !== "manual") {
      const text = mode === "auto" ? taxText(tax, totals.base) : "";
      form.setValue(tax, text, { shouldValidate: form.formState.isSubmitted });
    }
  };

  const clientId = form.watch("clientId");
  const project = form.watch("project").trim();
  const projectChips = projects
    .filter(
      (option) =>
        (!clientId || option.clientId === clientId) &&
        option.name !== project &&
        includesWords(option.name, project),
    )
    .filter(
      ({ name }, index, all) =>
        all.findIndex((other) => other.name === name) === index,
    )
    .slice(0, MAX_PROJECT_CHIPS);

  const handleSubmit = form.handleSubmit((values) =>
    onSubmit({
      amount: parseAmount(values.amount, currency) ?? 0,
      iva: parseAmount(values.iva, currency),
      isr: parseAmount(values.isr, currency),
      description: values.description.trim() || null,
      date: civilMoment(values.on, timeZone, income?.date),
      image: values.image,
      clientId: values.clientId,
      kind: values.kind,
      project: values.project.trim() || null,
      paymentMethod: values.paymentMethod,
    }),
  );

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          <FormField
            control={form.control}
            name="amount"
            render={({ field: { onChange, ...field } }) => (
              <FormItem>
                <FormLabel>Monto</FormLabel>
                <FormControl>
                  <MoneyInput
                    {...field}
                    isHero
                    autoFocus={!income}
                    onValueChange={(text) => {
                      onChange(text);
                      const amount = parseAmount(text, currency);
                      for (const tax of ["iva", "isr"] as const) {
                        if (modes[tax] === "auto") {
                          form.setValue(tax, taxText(tax, amount));
                        }
                      }
                    }}
                  />
                </FormControl>
                <FormDescription>
                  Antes de impuestos. Si facturaste, es el subtotal.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <fieldset className="space-y-4">
            <legend className="sr-only">Impuestos</legend>
            <div className="flex flex-wrap gap-2">
              {(["iva", "isr"] as const).map((tax) => (
                <ToggleChip
                  key={tax}
                  isOn={modes[tax] !== "off"}
                  onClick={() =>
                    setTax(tax, modes[tax] === "off" ? "auto" : "off")
                  }
                >
                  {TAXES[tax].name}
                  {modes[tax] === "manual" ? null : ` ${TAXES[tax].percent}`}
                </ToggleChip>
              ))}
            </div>
            {hasTaxes ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(["iva", "isr"] as const).map((tax) =>
                    modes[tax] === "off" ? null : (
                      <FormField
                        key={tax}
                        control={form.control}
                        name={tax}
                        render={({ field: { onChange, ...field } }) => (
                          <FormItem className="min-w-0 content-start">
                            <FormLabel>{TAXES[tax].label}</FormLabel>
                            <FormControl>
                              <MoneyInput
                                {...field}
                                onValueChange={(text) => {
                                  onChange(text);
                                  if (text !== field.value) {
                                    setTax(tax, "manual");
                                  }
                                }}
                                action={
                                  modes[tax] === "manual" ? (
                                    <Button
                                      type="button"
                                      variant="secondary"
                                      size="sm"
                                      className="h-7 shrink-0 px-2 text-xs"
                                      disabled={totals.base === 0}
                                      onClick={() => setTax(tax, "auto")}
                                    >
                                      {`Calcular ${TAXES[tax].percent}`}
                                    </Button>
                                  ) : null
                                }
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    ),
                  )}
                </div>
                <div className="flex items-baseline justify-between gap-4 border-t pt-3">
                  <span className="text-ui">Llega a tu cuenta</span>
                  <output className="text-figure font-medium">
                    <MoneyFigure value={roundToCents(totals.net)} />
                  </output>
                </div>
              </>
            ) : null}
          </fieldset>

          <FormField
            control={form.control}
            name="clientId"
            render={({ field }) => (
              <FormItem>
                <FormLabel id="ingreso-cliente" htmlFor={undefined}>
                  Cliente
                </FormLabel>
                <FormControl>
                  <ClientPicker
                    aria-labelledby="ingreso-cliente"
                    clients={clients}
                    value={field.value}
                    onValueChange={field.onChange}
                    onCreate={onCreateClient}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Concepto</FormLabel>
                <FormControl>
                  <Input
                    {...field}
                    placeholder="Factura 128, diseño de marca"
                    autoComplete="off"
                  />
                </FormControl>
                <FormDescription>
                  Opcional. Sin él verás el nombre del cliente.
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="on"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Fecha</FormLabel>
                  <FormControl>
                    <DateField
                      value={field.value}
                      onValueChange={field.onChange}
                      max={today}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel htmlFor={undefined}>Factura</FormLabel>
                  <ReceiptField
                    kind="factura"
                    value={field.value}
                    onChange={field.onChange}
                    onUploadingChange={setIsUploading}
                    onPreview={setPreviewUrl}
                    disabled={isPending}
                  />
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {hasDetails ? (
            <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Tipo</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {INCOME_KINDS.map((kind) => (
                          <SelectItem key={kind} value={kind}>
                            {INCOME_KIND_LABELS[kind]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="paymentMethod"
                render={({ field }) => (
                  <FormItem className="min-w-0">
                    <FormLabel>Cómo te pagaron</FormLabel>
                    <Select
                      value={field.value ?? NO_METHOD}
                      onValueChange={(value) =>
                        field.onChange(value === NO_METHOD ? null : value)
                      }
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value={NO_METHOD}>Sin registrar</SelectItem>
                        {PAYMENT_METHODS.map((method) => (
                          <SelectItem key={method} value={method}>
                            {PAYMENT_METHOD_LABELS[method]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="project"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Proyecto</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Rediseño de marca"
                        autoComplete="off"
                      />
                    </FormControl>
                    {projectChips.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {projectChips.map(({ name }) => (
                          <button
                            key={name}
                            type="button"
                            className={cn(CHIP_CLASS, "hover:bg-accent/50")}
                            onClick={() => field.onChange(name)}
                          >
                            <span className="truncate">{name}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          ) : (
            <div className="-mt-2 -ml-2.5">
              <AddFieldButton onClick={() => setHasDetails(true)}>
                Agregar tipo, forma de pago o proyecto
              </AddFieldButton>
            </div>
          )}
        </ModalBody>

        <FormFooter
          submitLabel={income ? "Guardar cambios" : "Registrar ingreso"}
          isPending={isPending}
          isBlocked={isUploading}
          onCancel={handleCancel}
          onDelete={onDelete}
        />
      </form>

      <ReceiptViewer url={previewUrl} onClose={() => setPreviewUrl(null)} />
    </Form>
  );
}
