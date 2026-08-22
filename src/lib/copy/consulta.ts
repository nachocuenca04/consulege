// ⚠ LEGAL REVIEW required before public launch (issue #4) — draft copy, not final.
const DISCLAIMER_TEXT =
  "Este asistente utiliza inteligencia artificial para brindarte información legal general " +
  "basada en los códigos y leyes vigentes en Argentina. No constituye asesoramiento legal " +
  "personalizado ni reemplaza la consulta con un profesional matriculado. La información " +
  "brindada no incluye análisis de jurisprudencia ni de doctrina, y no debe utilizarse como " +
  "única base para tomar decisiones legales importantes.";

// ⚠ LEGAL REVIEW required before public launch (issue #4) — draft copy, adapted from issue text
// after the provider switch from Anthropic to OpenAI.
const CONSENT_TEXT =
  "Tu consulta se procesa mediante un servicio de inteligencia artificial (OpenAI) con sede " +
  "fuera de la Argentina, lo que implica una transferencia internacional de tus datos personales " +
  "conforme la Ley 25.326. Al continuar, das tu consentimiento para esta transferencia.";

export const FUERA_DE_ALCANCE_MESSAGE =
  "Tu consulta está fuera del alcance de las ramas del derecho que cubrimos actualmente " +
  "(civil y comercial, laboral, derecho del consumidor, y derecho de familia). Te recomendamos " +
  "consultar directamente con un profesional matriculado.";

export const SIN_FUNDAMENTO_MESSAGE =
  "No encontramos una base normativa clara aplicable a tu caso dentro de los códigos y leyes " +
  "que cubrimos. Te recomendamos consultar directamente con un profesional matriculado.";

export const GENERACION_ERROR_MESSAGE = "Ocurrió un error al generar tu consulta. Intentá nuevamente.";

export const PROCESANDO_INCOMPLETO_MESSAGE = "Esta consulta quedó incompleta y no se generó un resultado.";

export const consulta = {
  disclaimer: {
    heading: "Antes de empezar",
    text: DISCLAIMER_TEXT,
    accept: "Entiendo y acepto",
  },
  consent: {
    heading: "Transferencia internacional de datos",
    text: CONSENT_TEXT,
    accept: "Acepto",
    accepting: "Guardando...",
    error: "No pudimos registrar tu consentimiento. Intentá nuevamente.",
  },
  form: {
    heading: "Contanos tu consulta",
    descripcionLabel: "Descripción del caso",
    grabarAudio: "Grabar audio",
    detenerGrabacion: "Detener grabación",
    subirAudio: "O subir un archivo de audio",
    transcribiendo: "Transcribiendo audio...",
    revisarTranscripcion: "Si usaste audio, revisá y corregí la transcripción en el campo de arriba antes de enviar.",
    submit: "Enviar consulta",
    microfonoError: "No pudimos acceder al micrófono. Verificá los permisos del navegador.",
    transcribirError: "Error al transcribir el audio.",
    enviarError: "Error al enviar tu consulta.",
    respuestaSinContenido: "Respuesta sin contenido.",
    quotaRemaining: (n: number) => (n === 1 ? "Te queda 1 consulta hoy." : `Te quedan ${n} consultas hoy.`),
    quotaExhausted: "Alcanzaste el límite de consultas por hoy. Volvé a intentar mañana.",
  },
  streaming: {
    stages: [
      "Analizando tu consulta...",
      "Buscando normativa aplicable...",
      "Redactando respuesta...",
    ],
    regenerando: "Ajustando la respuesta para asegurar el fundamento legal...",
  },
  result: {
    heading: "Resultado",
    encuadreLegal: "Encuadre legal:",
    articulosCitados: "Artículos citados",
    nuevaConsulta: "Hacer otra consulta",
    eliminada: "Esta consulta fue eliminada.",
    delete: {
      trigger: "Eliminar esta consulta",
      confirmWarning: "¿Estás seguro?",
      confirmPrompt: "Esta acción elimina permanentemente esta consulta y no se puede deshacer.",
      confirm: "Sí, eliminar",
      confirming: "Eliminando...",
      cancel: "Cancelar",
      error: "No pudimos eliminar la consulta. Intentá nuevamente.",
    },
  },
  sugerencias: {
    heading: "Profesionales matriculados sugeridos",
    intro:
      "Si querés, podés referir tu consulta a un profesional. Primero se comparte con él o ella un resumen " +
      "anonimizado de tu caso; vos decidís después si además querés compartir tus datos de contacto.",
    cargando: "Buscando profesionales matriculados...",
    loadError: "No pudimos cargar los profesionales sugeridos.",
    referir: "Referir mi consulta a este profesional",
    enviando: "Enviando...",
    referido: "Se compartió un resumen anonimizado de tu consulta con este profesional.",
    compartirContacto: "Compartir también mis datos de contacto",
    compartiendo: "Compartiendo tus datos de contacto...",
    compartido: "Tus datos de contacto fueron compartidos con este profesional.",
    error: "Ocurrió un error. Intentá nuevamente.",
  },
};
