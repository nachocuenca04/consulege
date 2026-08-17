import { redirect, notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { consultas } from "@/db/schema";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import {
  FUERA_DE_ALCANCE_MESSAGE,
  SIN_FUNDAMENTO_MESSAGE,
  GENERACION_ERROR_MESSAGE,
  PROCESANDO_INCOMPLETO_MESSAGE,
} from "@/lib/copy/consulta";
import type { ConsultaOutcome, RespuestaIa } from "@/components/consulta/ConsultaResultView";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { HistorialDetailClient } from "./HistorialDetailClient";

export default async function HistorialDetailPage({ params }: { params: Promise<{ id: string }> }) {
  let actor;
  try {
    actor = await requireRole(["cliente"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw err;
  }

  const { id } = await params;

  const [row] = await db
    .select({
      id: consultas.id,
      estado: consultas.estado,
      respuestaIa: consultas.respuestaIa,
    })
    .from(consultas)
    .where(and(eq(consultas.id, id), eq(consultas.clienteId, actor.userId)))
    .limit(1);

  if (!row) {
    notFound();
  }

  let outcome: ConsultaOutcome;
  switch (row.estado) {
    case "completada":
      outcome = { estado: "completada", respuesta: row.respuestaIa as RespuestaIa };
      break;
    case "sin_fundamento":
      outcome = { estado: "sin_fundamento", mensaje: SIN_FUNDAMENTO_MESSAGE };
      break;
    case "fuera_de_alcance":
      outcome = { estado: "fuera_de_alcance", mensaje: FUERA_DE_ALCANCE_MESSAGE };
      break;
    case "error":
      outcome = { estado: "error", mensaje: GENERACION_ERROR_MESSAGE };
      break;
    default:
      outcome = { estado: "error", mensaje: PROCESANDO_INCOMPLETO_MESSAGE };
  }

  return (
    <>
      <TopNavBar authed />
      <HistorialDetailClient consultaId={row.id} outcome={outcome} />
      <Footer />
    </>
  );
}
