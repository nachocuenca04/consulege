"use client";

import { useEffect, useRef, useState } from "react";
import { consulta as copy } from "@/lib/copy/consulta";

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

  if (loadError) return <p style={{ color: "crimson" }}>{loadError}</p>;
  if (sugerencias === null) return <p>{copy.sugerencias.cargando}</p>;
  if (sugerencias.length === 0) return null;

  return (
    <div style={{ marginTop: 24 }}>
      <h2>{copy.sugerencias.heading}</h2>
      <p style={{ fontSize: "0.85em", color: "#555" }}>{copy.sugerencias.intro}</p>
      <ul style={{ listStyle: "none", padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {sugerencias.map((profesional) => {
          const status = statusByProfesional[profesional.id] ?? "idle";
          return (
            <li key={profesional.id} style={{ border: "1px solid #ccc", padding: 12 }}>
              <p>
                <strong>{profesional.colegio}</strong> — {profesional.especialidad.join(", ")}
              </p>
              {status === "idle" && (
                <button type="button" onClick={() => referir(profesional.id)}>
                  {copy.sugerencias.referir}
                </button>
              )}
              {status === "referring" && <p>{copy.sugerencias.enviando}</p>}
              {status === "referred" && (
                <>
                  <p>{copy.sugerencias.referido}</p>
                  <button type="button" onClick={() => compartirContacto(profesional.id)}>
                    {copy.sugerencias.compartirContacto}
                  </button>
                </>
              )}
              {status === "granting" && <p>{copy.sugerencias.compartiendo}</p>}
              {status === "granted" && <p>{copy.sugerencias.compartido}</p>}
              {status === "error" && <p style={{ color: "crimson" }}>{copy.sugerencias.error}</p>}
            </li>
          );
        })}
      </ul>
    </div>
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
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>{copy.disclaimer.heading}</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{copy.disclaimer.text}</p>
        <button onClick={handleAcceptDisclaimer}>{copy.disclaimer.accept}</button>
      </main>
    );
  }

  if (step === "consent") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>{copy.consent.heading}</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{copy.consent.text}</p>
        {error && <p style={{ color: "crimson" }}>{error}</p>}
        <button onClick={handleAcceptConsent} disabled={loading}>
          {loading ? copy.consent.accepting : copy.consent.accept}
        </button>
      </main>
    );
  }

  if (step === "form") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>{copy.form.heading}</h1>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label>
            {copy.form.descripcionLabel}
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={8}
              required
              style={{ width: "100%", display: "block" }}
            />
          </label>

          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            {!recording ? (
              <button type="button" onClick={startRecording} disabled={transcribing}>
                {copy.form.grabarAudio}
              </button>
            ) : (
              <button type="button" onClick={stopRecording}>
                {copy.form.detenerGrabacion}
              </button>
            )}
            <label style={{ cursor: "pointer" }}>
              {copy.form.subirAudio}
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                disabled={transcribing || recording}
                style={{ display: "block" }}
              />
            </label>
          </div>
          {transcribing && <p>{copy.form.transcribiendo}</p>}
          <p style={{ fontSize: "0.85em", color: "#555" }}>{copy.form.revisarTranscripcion}</p>

          {error && <p style={{ color: "crimson" }}>{error}</p>}
          <button type="submit" disabled={!texto.trim() || transcribing}>
            {copy.form.submit}
          </button>
        </form>
      </main>
    );
  }

  if (step === "streaming") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>{copy.streaming.heading}</h1>
        {regenerating && <p>{copy.streaming.regenerando}</p>}
        <p style={{ whiteSpace: "pre-wrap" }}>{streamedText}</p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
      <h1>{copy.result.heading}</h1>
      {result && result.estado === "completada" && (
        <>
          <p>
            <strong>{copy.result.encuadreLegal}</strong> {result.respuesta.encuadre_legal}
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>{result.respuesta.texto_respuesta}</p>
          <h2>{copy.result.articulosCitados}</h2>
          <ul>
            {result.respuesta.articulos_citados.map((articulo) => (
              <li key={`${articulo.codigo}-${articulo.articulo}`}>
                {articulo.codigo}, {copy.result.articuloPrefix} {articulo.articulo}
              </li>
            ))}
          </ul>
          <p style={{ fontSize: "0.85em", color: "#555" }}>{result.respuesta.nota_alcance}</p>
        </>
      )}
      {result && result.estado !== "completada" && <p>{result.mensaje}</p>}
      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState !== "deleted" && <SugerenciasSection consultaId={result.consultaId} />}

      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState === "deleted" && <p>{copy.result.eliminada}</p>}

      {result &&
        (result.estado === "completada" || result.estado === "sin_fundamento") &&
        deleteState !== "deleted" && (
          <div style={{ marginTop: 24 }}>
            {deleteState === "idle" && (
              <button type="button" onClick={() => setDeleteState("confirming")} style={{ color: "crimson" }}>
                {copy.result.delete.trigger}
              </button>
            )}
            {deleteState === "confirming" && (
              <div style={{ border: "1px solid crimson", padding: 12 }}>
                <p>
                  <strong>{copy.result.delete.confirmWarning}</strong> {copy.result.delete.confirmPrompt}
                </p>
                <div style={{ display: "flex", gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => handleDeleteConsulta(result.consultaId)}
                    style={{ color: "crimson" }}
                  >
                    {copy.result.delete.confirm}
                  </button>
                  <button type="button" onClick={() => setDeleteState("idle")}>
                    {copy.result.delete.cancel}
                  </button>
                </div>
              </div>
            )}
            {deleteState === "deleting" && <p>{copy.result.delete.confirming}</p>}
          </div>
        )}

      <button onClick={handleNewConsultation}>{copy.result.nuevaConsulta}</button>
    </main>
  );
}
