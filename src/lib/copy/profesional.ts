import type { RamaDerecho } from "@/db/schema";

const RAMA_DERECHO_LABELS: Record<RamaDerecho, string> = {
  civil_comercial: "Civil y Comercial",
  laboral: "Laboral",
  derecho_consumidor: "Derecho del Consumidor",
  derecho_familia: "Derecho de Familia",
};

/** especialidad columns are stored as text[], not the narrower RamaDerecho[] type — falls back to the raw value for anything unrecognized. */
export function getRamaDerechoLabel(rama: string): string {
  return RAMA_DERECHO_LABELS[rama as RamaDerecho] ?? rama;
}

export const registroProfesional = {
  heading: "Registrate como profesional",
  intro:
    "Completá tus datos para solicitar la verificación como profesional matriculado. " +
    "Un administrador va a revisar tu solicitud antes de aprobarla.",
  dniCuitLabel: "DNI / CUIT",
  matriculaLabel: "Matrícula profesional",
  colegioLabel: "Colegio",
  colegioFijo: "Colegio de Abogados de Mendoza",
  especialidadLabel: "Especialidad",
  especialidadHint: "Elegí al menos una.",
  especialidadError: "Seleccioná al menos una especialidad.",
  submit: "Enviar solicitud",
  submitting: "Enviando...",
  errorGenerico: "No pudimos registrar tu solicitud. Intentá nuevamente.",
};

export const perfilProfesional = {
  heading: "Mi perfil profesional",
  colegio: "Colegio",
  especialidad: "Especialidad",
  revalidaEn: "Válido hasta",
  estado: {
    pendiente: "En revisión",
    pendienteDetalle:
      "Tu registro profesional está siendo revisado. Te notificaremos cuando se complete la verificación.",
    rechazado: "No verificado",
    rechazadoDetalle:
      "Tu solicitud de verificación no fue aprobada. Contactá con soporte si creés que se trata de un error.",
  },
};
