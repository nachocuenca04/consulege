"use client";

import { useEffect, useState } from "react";
import { Sparkles, Gavel, Info } from "lucide-react";
import { consulta as copy } from "@/lib/copy/consulta";
import { getRamaDerechoLabel } from "@/lib/copy/profesional";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";

export type ArticuloCitado = { codigo: string; articulo: string; texto: string };

export type RespuestaIa = {
  encuadre_legal: string;
  articulos_citados: ArticuloCitado[];
  texto_respuesta: string;
  nota_alcance: string;
};

export type ConsultaOutcome =
  | { estado: "completada"; respuesta: RespuestaIa }
  | { estado: "sin_fundamento" | "fuera_de_alcance" | "error"; mensaje: string };

type SuggestedProfesional = { id: string; colegio: string; especialidad: string[] };
type ReferralStatus = "idle" | "referring" | "referred" | "granting" | "granted" | "error";

/**
 * Suggested professionals for a completada/sin_fundamento consultation
 * (issue #6). Its own component (not inline) so its fetch-on-mount effect
 * is scoped to this consultaId, not the whole result view's lifecycle.
 */
function SugerenciasSection({ consultaId }: { consultaId: string }) {
  const [sugerencias, setSugerencias] = useState<SuggestedProfesional[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusByProfesional, setStatusByProfesional] = useState<Record<string, ReferralStatus>>({});

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/consultas/${consultaId}/sugerencias`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setSugerencias(data.sugerencias ?? []);
      })
      .catch(() => {
        if (!cancelled) setLoadError(copy.sugerencias.loadError);
      });
    return () => {
      cancelled = true;
    };
  }, [consultaId]);

  async function referir(profesionalId: string) {
    setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "referring" }));
    try {
      const res = await fetch(`/api/consultas/${consultaId}/consentimiento`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profesionalId }),
      });
      if (!res.ok) throw new Error();
      setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "referred" }));
    } catch {
      setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "error" }));
    }
  }

  async function compartirContacto(profesionalId: string) {
    setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "granting" }));
    try {
      const res = await fetch(`/api/consultas/${consultaId}/consentimiento`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profesionalId }),
      });
      if (!res.ok) throw new Error();
      setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "granted" }));
    } catch {
      setStatusByProfesional((prev) => ({ ...prev, [profesionalId]: "error" }));
    }
  }

  if (loadError) return <p className="text-body-sm text-error">{loadError}</p>;
  if (sugerencias === null) return <p className="text-body-sm text-on-surface-variant">{copy.sugerencias.cargando}</p>;
  if (sugerencias.length === 0) return null;

  return (
    <section className="mt-3xl">
      <h2 className="font-serif text-headline-lg font-semibold text-primary mb-xs">{copy.sugerencias.heading}</h2>
      <p className="text-body-md text-on-surface-variant max-w-[42rem] mb-lg">{copy.sugerencias.intro}</p>
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-lg list-none p-0">
        {sugerencias.map((profesional, index) => {
          const status = statusByProfesional[profesional.id] ?? "idle";
          return (
            <li
              key={profesional.id}
              className="animate-card-fade-in-up"
              style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            >
              <Card className="p-lg h-full flex flex-col">
                <div className="mb-md">
                  <VerifiedBadge />
                </div>
                <h3 className="font-serif text-headline-md text-primary mb-xs">{profesional.colegio}</h3>
                <p className="text-body-sm text-on-surface-variant mb-md">
                  {profesional.especialidad.map((rama) => getRamaDerechoLabel(rama)).join(", ")}
                </p>
                <div className="mt-auto">
                  {status === "idle" && (
                    <Button variant="secondary" onClick={() => referir(profesional.id)} className="w-full">
                      {copy.sugerencias.referir}
                    </Button>
                  )}
                  {status === "referring" && <p className="text-body-sm text-on-surface-variant">{copy.sugerencias.enviando}</p>}
                  {status === "referred" && (
                    <div className="flex flex-col gap-sm">
                      <p className="text-body-sm text-on-surface-variant">{copy.sugerencias.referido}</p>
                      <Button variant="primary" onClick={() => compartirContacto(profesional.id)} className="w-full">
                        {copy.sugerencias.compartirContacto}
                      </Button>
                    </div>
                  )}
                  {status === "granting" && <p className="text-body-sm text-on-surface-variant">{copy.sugerencias.compartiendo}</p>}
                  {status === "granted" && <p className="text-body-sm text-legal-gold font-semibold">{copy.sugerencias.compartido}</p>}
                  {status === "error" && <p className="text-body-sm text-error">{copy.sugerencias.error}</p>}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Renders a consultation's outcome — shared between the live consulta flow
 * (issue #4/#6) and the consultation-history detail view (issue #7's
 * deferred mi_historial page), since both display the exact same data
 * shape. `consultaId` is optional because the live flow's SSE payload
 * doesn't include one for fuera_de_alcance/error outcomes (see
 * POST /api/consultas) — delete/referral are simply unavailable there,
 * same as before this extraction. The history detail page always has a
 * real id (read straight from the DB row), so every outcome is manageable
 * from there regardless of estado.
 */
export function ConsultaResultView({
  consultaId,
  outcome,
  onBack,
  backLabel,
}: {
  consultaId?: string;
  outcome: ConsultaOutcome;
  onBack: () => void;
  backLabel: string;
}) {
  const [deleteState, setDeleteState] = useState<"idle" | "confirming" | "deleting" | "deleted">("idle");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDeleteConsulta() {
    if (!consultaId) return;
    setDeleteState("deleting");
    try {
      const res = await fetch(`/api/consultas/${consultaId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setDeleteState("deleted");
    } catch {
      setDeleteError(copy.result.delete.error);
      setDeleteState("confirming");
    }
  }

  const canRefer = Boolean(consultaId) && (outcome.estado === "completada" || outcome.estado === "sin_fundamento");

  return (
    <main className="flex-grow px-margin-mobile md:px-margin-desktop py-3xl max-w-container-max mx-auto w-full animate-step-in">
      {outcome.estado === "completada" && (
        <>
          <div className="flex items-center gap-sm text-primary mb-md">
            <Sparkles className="w-5 h-5" />
            <span className="text-label-md uppercase tracking-widest">{copy.result.heading}</span>
          </div>

          <Card className="p-lg mb-lg">
            <p className="text-label-md text-legal-gold mb-xs">{copy.result.encuadreLegal}</p>
            <p className="font-serif text-headline-md text-primary mb-lg">{outcome.respuesta.encuadre_legal}</p>
            <p className="text-body-md text-on-surface-variant whitespace-pre-wrap leading-relaxed">
              {outcome.respuesta.texto_respuesta}
            </p>
          </Card>

          {outcome.respuesta.articulos_citados.length > 0 && (
            <div className="mb-lg">
              <h2 className="font-serif text-headline-md text-primary mb-md">{copy.result.articulosCitados}</h2>
              <div className="flex flex-col gap-md">
                {outcome.respuesta.articulos_citados.map((articulo) => (
                  <div
                    key={`${articulo.codigo}-${articulo.articulo}`}
                    className="bg-surface-container-low border-l-4 border-legal-gold p-md rounded-r-lg"
                  >
                    <div className="flex items-center gap-xs mb-xs text-legal-gold">
                      <Gavel className="w-4 h-4" />
                      <span className="text-label-sm">
                        {articulo.articulo}, {articulo.codigo}
                      </span>
                    </div>
                    <p className="font-serif italic text-body-lg text-on-surface">{articulo.texto}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-surface-container-high/50 border border-outline rounded-xl p-lg flex gap-lg items-center mb-3xl">
            <div className="bg-primary-container p-md rounded-full text-on-primary-container flex-shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <p className="text-body-sm text-on-surface-variant">{outcome.respuesta.nota_alcance}</p>
          </div>
        </>
      )}

      {outcome.estado !== "completada" && (
        <Card className="p-lg mb-3xl max-w-[42rem]">
          <p className="text-body-md text-on-surface-variant">{outcome.mensaje}</p>
        </Card>
      )}

      {canRefer && deleteState !== "deleted" && <SugerenciasSection consultaId={consultaId!} />}

      {consultaId && deleteState === "deleted" && (
        <p className="text-body-md text-on-surface-variant mt-xl">{copy.result.eliminada}</p>
      )}

      {consultaId && deleteState !== "deleted" && (
        <div className="mt-xl">
          {deleteError && <p className="text-body-sm text-error mb-md">{deleteError}</p>}
          {deleteState === "idle" && (
            <button
              type="button"
              onClick={() => setDeleteState("confirming")}
              className="text-label-md text-error hover:underline"
            >
              {copy.result.delete.trigger}
            </button>
          )}
          {deleteState === "confirming" && (
            <div className="border border-error rounded-lg p-md max-w-[36rem]">
              <p className="text-body-sm text-on-surface-variant mb-md">
                <strong className="text-on-surface">{copy.result.delete.confirmWarning}</strong>{" "}
                {copy.result.delete.confirmPrompt}
              </p>
              <div className="flex gap-md">
                <Button variant="danger" onClick={handleDeleteConsulta}>
                  {copy.result.delete.confirm}
                </Button>
                <Button variant="secondary" onClick={() => setDeleteState("idle")}>
                  {copy.result.delete.cancel}
                </Button>
              </div>
            </div>
          )}
          {deleteState === "deleting" && <p className="text-body-sm text-on-surface-variant">{copy.result.delete.confirming}</p>}
        </div>
      )}

      <div className="mt-xl">
        <Button variant="secondary" onClick={onBack}>
          {backLabel}
        </Button>
      </div>
    </main>
  );
}
