import { z } from "zod";

import { amountProblem } from "~/lib/amount";

/** Campo de importe para un formulario. Se guarda como texto y se lee con
 *  `parseAmount` al enviar. */
export const amountField = (
  currency: string,
  options?: { isRequired?: boolean },
) =>
  z.string().superRefine((text, ctx) => {
    const message = amountProblem(text, currency, options);
    if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
  });
