"use client";

import { useEffect, useRef, useState } from "react";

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
        if (!cancelled) setLoadError("No pudimos cargar los profesionales sugeridos.");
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
  if (sugerencias === null) return <p>Buscando profesionales matriculados...</p>;
  if (sugerencias.length === 0) return null;

  return (
    <div style={{ marginTop: 24 }}>
      <h2>Profesionales matriculados sugeridos</h2>
      <p style={{ fontSize: "0.85em", color: "#555" }}>
        Si querés, podés referir tu consulta a un profesional. Primero se comparte con él o ella un resumen
        anonimizado de tu caso; vos decidís después si además querés compartir tus datos de contacto.
      </p>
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
                  Referir mi consulta a este profesional
                </button>
              )}
              {status === "referring" && <p>Enviando...</p>}
              {status === "referred" && (
                <>
                  <p>Se compartió un resumen anonimizado de tu consulta con este profesional.</p>
                  <button type="button" onClick={() => compartirContacto(profesional.id)}>
                    Compartir también mis datos de contacto
                  </button>
                </>
              )}
              {status === "granting" && <p>Compartiendo tus datos de contacto...</p>}
              {status === "granted" && <p>Tus datos de contacto fueron compartidos con este profesional.</p>}
              {status === "error" && <p style={{ color: "crimson" }}>Ocurrió un error. Intentá nuevamente.</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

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
      setError("No pudimos registrar tu consentimiento. Intentá nuevamente.");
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
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Error al transcribir el audio.");
      setTexto((prev) => (prev.trim() ? `${prev.trim()} ${data.texto}` : data.texto));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al transcribir el audio.");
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
      setError("No pudimos acceder al micrófono. Verificá los permisos del navegador.");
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
        throw new Error(typeof data.error === "string" ? data.error : "Error al enviar tu consulta.");
      }
      if (!res.body) throw new Error("Respuesta sin contenido.");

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
      setError(err instanceof Error ? err.message : "Error al enviar tu consulta.");
      setStep("form");
    }
  }

  function handleNewConsultation() {
    setTexto("");
    setStreamedText("");
    setResult(null);
    setError(null);
    setStep("form");
  }

  if (step === "disclaimer") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>Antes de empezar</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{DISCLAIMER_TEXT}</p>
        <button onClick={handleAcceptDisclaimer}>Entiendo y acepto</button>
      </main>
    );
  }

  if (step === "consent") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>Transferencia internacional de datos</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{CONSENT_TEXT}</p>
        {error && <p style={{ color: "crimson" }}>{error}</p>}
        <button onClick={handleAcceptConsent} disabled={loading}>
          {loading ? "Guardando..." : "Acepto"}
        </button>
      </main>
    );
  }

  if (step === "form") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>Contanos tu consulta</h1>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label>
            Descripción del caso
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
                Grabar audio
              </button>
            ) : (
              <button type="button" onClick={stopRecording}>
                Detener grabación
              </button>
            )}
            <label style={{ cursor: "pointer" }}>
              O subir un archivo de audio
              <input
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                disabled={transcribing || recording}
                style={{ display: "block" }}
              />
            </label>
          </div>
          {transcribing && <p>Transcribiendo audio...</p>}
          <p style={{ fontSize: "0.85em", color: "#555" }}>
            Si usaste audio, revisá y corregí la transcripción en el campo de arriba antes de enviar.
          </p>

          {error && <p style={{ color: "crimson" }}>{error}</p>}
          <button type="submit" disabled={!texto.trim() || transcribing}>
            Enviar consulta
          </button>
        </form>
      </main>
    );
  }

  if (step === "streaming") {
    return (
      <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
        <h1>Analizando tu consulta...</h1>
        {regenerating && <p>Ajustando la respuesta para asegurar el fundamento legal...</p>}
        <p style={{ whiteSpace: "pre-wrap" }}>{streamedText}</p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 600, margin: "4rem auto", fontFamily: "sans-serif" }}>
      <h1>Resultado</h1>
      {result && result.estado === "completada" && (
        <>
          <p>
            <strong>Encuadre legal:</strong> {result.respuesta.encuadre_legal}
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>{result.respuesta.texto_respuesta}</p>
          <h2>Artículos citados</h2>
          <ul>
            {result.respuesta.articulos_citados.map((articulo) => (
              <li key={`${articulo.codigo}-${articulo.articulo}`}>
                {articulo.codigo}, Art. {articulo.articulo}
              </li>
            ))}
          </ul>
          <p style={{ fontSize: "0.85em", color: "#555" }}>{result.respuesta.nota_alcance}</p>
        </>
      )}
      {result && result.estado !== "completada" && <p>{result.mensaje}</p>}
      {result && (result.estado === "completada" || result.estado === "sin_fundamento") && (
        <SugerenciasSection consultaId={result.consultaId} />
      )}
      <button onClick={handleNewConsultation}>Hacer otra consulta</button>
    </main>
  );
}
