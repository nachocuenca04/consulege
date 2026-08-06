import { z } from "zod";
import { RAMAS_DERECHO } from "@/db/schema";

export const registroProfesionalSchema = z.object({
  dniCuit: z.string().trim().min(7).max(20),
  matricula: z.string().trim().min(1).max(50),
  especialidad: z.array(z.enum(RAMAS_DERECHO)).min(1),
});

export const verificarProfesionalSchema = z.object({
  aprobado: z.boolean(),
  // Admin can override the default (verification date + 9 months); ISO
  // date string (YYYY-MM-DD). Ignored when aprobado is false.
  revalidaEn: z.string().date().optional(),
});
