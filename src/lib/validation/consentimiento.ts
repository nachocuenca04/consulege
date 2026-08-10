import { z } from "zod";

export const consentimientoSchema = z.object({
  profesionalId: z.string().uuid(),
});

export type ConsentimientoInput = z.infer<typeof consentimientoSchema>;
