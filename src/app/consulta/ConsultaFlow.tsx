"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Paperclip, Send, Sparkles, Gavel, Info } from "lucide-react";
import { consulta as copy } from "@/lib/copy/consulta";
import { getRamaDerechoLabel } from "@/lib/copy/profesional";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";

type Step = "disclaimer" | "consent" | "form" | "streaming" | "result";

type ArticuloCitado = { codigo: string; articulo: string; texto: string };

type RespuestaIa = {
  encuadre_legal: string;
  articulos_citados: ArticuloCitado[];
  texto_respuesta: string;
  nota_alcance: string;
};

type ResultState =
  | { estado: "completada"; respuesta: RespuestaIa; consultaId: string }
  | { estado: "sin_fundamento"; mensaje: string; consultaId: string }
  | { estado: "fuera_de_alcance" | "error"; mensaje: string };

type SuggestedProfesional = { id: string; colegio: string; especialidad: string[] };
type ReferralStatus = "idle" | "referring" | "referred" | "granting" | "granted" | "error";

/**
 * Suggested professionals for a completada/sin_fundamento consultation
 * (issue #6). Its own component (not inline in the "result" branch) so its
 * fetch-on-mount effect is scoped to this consultaId, not the whole
 * ConsultaFlow lifecycle.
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
        {sugerencias.map((profesional) => {
          const status = statusByProfesional[profesional.id] ?? "idle";
          return (
            <li key={profesional.id}>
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

function parseSseFrame(frame: string): { event: string; data: unknown } | null {
  const eventMatch = frame.match(/^event: (.+)$/m);
  const dataMatch = frame.match(/^data: (.+)$/m);
  if (!eventMatch || !dataMatch) return null;
  return { event: eventMatch[1], data: JSON.parse(dataMatch[1]) };
}

export function ConsultaFlow({ hasConsent }: { hasConsent: boolean }) {
  const [step, setStep] = useState<Step>("disclaimer");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [streamedText, setStreamedText] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [result, setResult] = useState<ResultState | null>(null);
  const [deleteState, setDeleteState] = useState<"idle" | "confirming" | "deleting" | "deleted">("idle");

  function handleAcceptDisclaimer() {
    setStep(hasConsent ? "form" : "consent");
  }

  async function handleAcceptConsent() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/perfil/consentimiento", { method: "POST" });
      if (!res.ok) throw new Error();
      setStep("form");
    } catch {
      setError(copy.consent.error);
    } finally {
      setLoading(false);
    }
  }

  async function transcribe(audio: Blob, filename: string) {
    setTranscribing(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("audio", audio, filename);
      const res = await fetch("/api/transcribir", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : copy.form.transcribirError);
      setTexto((prev) => (prev.trim() ? `${prev.trim()} ${data.texto}` : data.texto));
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.form.transcribirError);
    } finally {
      setTranscribing(false);
    }
  }

  async function startRecording() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        void transcribe(blob, "consulta.webm");
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError(copy.form.microfonoError);
    }
  }

  function stopRecording() {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await transcribe(file, file.name);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStreamedText("");
    setRegenerating(false);
    setResult(null);
    setStep("streaming");

    try {
      const res = await fetch("/api/consultas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (data.error === "CONSENT_REQUIRED") {
          setStep("consent");
          return;
        }
        throw new Error(typeof data.error === "string" ? data.error : copy.form.enviarError);
      }
      if (!res.body) throw new Error(copy.form.respuestaSinContenido);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // Native EventSource only supports GET with no body, so this consulta
      // stream (POST, with a body) is parsed manually frame-by-frame.
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";

        for (const frame of frames) {
          const parsed = parseSseFrame(frame);
          if (!parsed) continue;
          const { event, data } = parsed as { event: string; data: Record<string, unknown> };

          if (event === "token") {
            setStreamedText((prev) => prev + (data.text as string));
          } else if (event === "regenerando") {
            setRegenerating(true);
            setStreamedText("");
          } else if (event === "done") {
            if (data.estado === "completada") {
              setResult({
                estado: "completada",
                respuesta: data.respuesta as RespuestaIa,
                consultaId: data.consultaId as string,
              });
            } else if (data.estado === "sin_fundamento") {
              setResult({
                estado: "sin_fundamento",
                mensaje: data.mensaje as string,
                consultaId: data.consultaId as string,
              });
            } else {
              setResult({ estado: "fuera_de_alcance", mensaje: data.mensaje as string });
            }
            setStep("result");
          } else if (event === "error") {
            setResult({ estado: "error", mensaje: data.message as string });
            setStep("result");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.form.enviarError);
      setStep("form");
    }
  }

  function handleNewConsultation() {
    setTexto("");
    setStreamedText("");
    setResult(null);
    setError(null);
    setDeleteState("idle");
    setStep("form");
  }

  async function handleDeleteConsulta(consultaId: string) {
    setDeleteState("deleting");
    try {
      const res = await fetch(`/api/consultas/${consultaId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      setDeleteState("deleted");
    } catch {
      setError(copy.result.delete.error);
      setDeleteState("confirming");
    }
  }

  if (step === "disclaimer") {
    return (
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[36rem] p-xl">
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-md">{copy.disclaimer.heading}</h1>
          <p className="text-body-md text-on-surface-variant whitespace-pre-wrap mb-lg">{copy.disclaimer.text}</p>
          <Button onClick={handleAcceptDisclaimer}>{copy.disclaimer.accept}</Button>
        </Card>
      </main>
    );
  }

  if (step === "consent") {
    return (
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[36rem] p-xl">
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-md">{copy.consent.heading}</h1>
          <p className="text-body-md text-on-surface-variant whitespace-pre-wrap mb-lg">{copy.consent.text}</p>
          {error && <p className="text-body-sm text-error mb-md">{error}</p>}
          <Button onClick={handleAcceptConsent} disabled={loading}>
            {loading ? copy.consent.accepting : copy.consent.accept}
          </Button>
        </Card>
      </main>
    );
  }

  if (step === "form") {
    return (
      <main className="flex-grow flex flex-col items-center px-margin-mobile md:px-margin-desktop py-3xl max-w-[48rem] mx-auto w-full">
        <h1 className="font-serif text-headline-lg-mobile md:text-display-lg-mobile font-bold text-primary text-center mb-xl">
          {copy.form.heading}
        </h1>
        <form
          onSubmit={handleSubmit}
          className="w-full bg-surface-container-lowest rounded-xl shadow-legal border border-outline-variant p-sm focus-within:ring-2 focus-within:ring-primary transition-all"
        >
          <label className="sr-only" htmlFor="legal-query">
            {copy.form.descripcionLabel}
          </label>
          <textarea
            id="legal-query"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={8}
            required
            placeholder={copy.form.descripcionLabel}
            className="w-full min-h-[160px] p-lg bg-transparent border-none focus:outline-none resize-none text-body-lg text-on-surface placeholder:text-outline-variant"
          />
          <div className="flex items-center justify-between border-t border-outline-variant/30 p-md flex-wrap gap-md">
            <div className="flex items-center gap-md">
              {!recording ? (
                <button
                  type="button"
                  onClick={startRecording}
                  disabled={transcribing}
                  className="p-sm text-outline hover:text-primary hover:bg-primary-fixed transition-colors rounded-lg flex items-center gap-xs disabled:opacity-50"
                >
                  <Mic className="w-5 h-5" />
                  <span className="text-label-sm hidden sm:inline">{copy.form.grabarAudio}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopRecording}
                  className="p-sm text-error hover:bg-error-container transition-colors rounded-lg flex items-center gap-xs"
                >
                  <Square className="w-5 h-5" />
                  <span className="text-label-sm hidden sm:inline">{copy.form.detenerGrabacion}</span>
                </button>
              )}
              <label className="p-sm text-outline hover:text-primary hover:bg-primary-fixed transition-colors rounded-lg flex items-center gap-xs cursor-pointer">
                <Paperclip className="w-5 h-5" />
                <span className="text-label-sm hidden sm:inline">{copy.form.subirAudio}</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleFileUpload}
                  disabled={transcribing || recording}
                  className="hidden"
                />
              </label>
            </div>
            <Button type="submit" disabled={!texto.trim() || transcribing}>
              {copy.form.submit}
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </form>
        {transcribing && <p className="text-body-sm text-on-surface-variant mt-md">{copy.form.transcribiendo}</p>}
        <p className="text-body-sm text-on-surface-variant mt-md text-center">{copy.form.revisarTranscripcion}</p>
        {error && <p className="text-body-sm text-error mt-md">{error}</p>}
      </main>
    );
  }

  if (step === "streaming") {
    return (
      <main className="flex-grow flex items-start justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[42rem] p-xl">
          <div className="flex items-center gap-sm text-primary mb-md">
            <Sparkles className="w-5 h-5" />
            <span className="text-label-md uppercase tracking-widest">{copy.streaming.heading}</span>
          </div>
          {regenerating && <p className="text-body-sm text-on-surface-variant mb-md">{copy.streaming.regenerando}</p>}
          <p className="text-body-md text-on-surface-variant whitespace-pre-wrap">{streamedText}</p>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex-grow px-margin-mobile md:px-margin-desktop py-3xl max-w-container-max mx-auto w-full">
      {result && result.estado === "completada" && (
        <>
          <div className="flex items-center gap-sm text-primary mb-md">
            <Sparkles className="w-5 h-5" />
            <span className="text-label-md uppercase tracking-widest">{copy.result.heading}</span>
          </div>

          <Card className="p-lg mb-lg">
            <p className="text-label-md text-legal-gold mb-xs">{copy.result.encuadreLegal}</p>
            <p className="font-serif text-headline-md text-primary mb-lg">{result.respuesta.encuadre_legal}</p>
            <p className="text-body-md text-on-surface-variant whitespace-pre-wrap leading-relaxed">
              {result.respuesta.texto_respuesta}
            </p>
          </Card>

          {result.respuesta.articulos_citados.length > 0 && (
            <div className="mb-lg">
              <h2 className="font-serif text-headline-md text-primary mb-md">{copy.result.articulosCitados}</h2>
              <div className="flex flex-col gap-md">
                {result.respuesta.articulos_citados.map((articulo) => (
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
            <p className="text-body-sm text-on-surface-variant">{result.respuesta.nota_alcance}</p>
          </div>
        </>
      )}

      {result && result.estado !== "completada" && (
        <Card className="p-lg mb-3xl max-w-[42rem]">
          <p className="text-body-md text-on-surface-variant">{result.mensaje}</p>
        </Card>
      )}

      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState !== "deleted" && <SugerenciasSection consultaId={result.consultaId} />}

      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState === "deleted" && <p className="text-body-md text-on-surface-variant mt-xl">{copy.result.eliminada}</p>}

      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState !== "deleted" && (
          <div className="mt-xl">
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
                  <Button variant="danger" onClick={() => handleDeleteConsulta(result.consultaId)}>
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
        <Button variant="secondary" onClick={handleNewConsultation}>
          {copy.result.nuevaConsulta}
        </Button>
      </div>
    </main>
  );
}
