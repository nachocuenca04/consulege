import { z } from "zod";

// Upper bound guards against pathological inputs (and runaway token costs on
// the classification/generation calls) without being restrictive for a real
// case description — Whisper transcriptions of a few minutes of speech land
// well under this.
export const crearConsultaSchema = z.object({
  texto: z.string().trim().min(1, "La descripción del caso no puede estar vacía.").max(8000),
});

export type CrearConsultaInput = z.infer<typeof crearConsultaSchema>;
