"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Paperclip, Send, Sparkles, Check } from "lucide-react";
import { consulta as copy } from "@/lib/copy/consulta";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConsultaResultView, type ConsultaOutcome, type RespuestaIa } from "@/components/consulta/ConsultaResultView";

type Step = "disclaimer" | "consent" | "form" | "streaming" | "result";

type Result = { consultaId?: string; outcome: ConsultaOutcome };

function parseSseFrame(frame: string): { event: string; data: unknown } | null {
  const eventMatch = frame.match(/^event: (.+)$/m);
  const dataMatch = frame.match(/^data: (.+)$/m);
  if (!eventMatch || !dataMatch) return null;
  return { event: eventMatch[1], data: JSON.parse(dataMatch[1]) };
}

export function ConsultaFlow({
  hasConsent,
  remainingConsultas,
}: {
  hasConsent: boolean;
  remainingConsultas: number;
}) {
  const [step, setStep] = useState<Step>("disclaimer");
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [remaining, setRemaining] = useState(remainingConsultas);

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const [streamedText, setStreamedText] = useState("");
  const [regenerating, setRegenerating] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  function handleAcceptDisclaimer() {
    setDisclaimerAccepted(true);
    setTimeout(() => setStep(hasConsent ? "form" : "consent"), 260);
  }

  useEffect(() => {
    if (step !== "streaming") return;
    const interval = setInterval(() => {
      setStageIndex((i) => Math.min(i + 1, copy.streaming.stages.length - 1));
    }, 2200);
    return () => clearInterval(interval);
  }, [step]);

  // Once real tokens are streaming in, the wait is over — jump straight to
  // the last stage rather than waiting for the timer to catch up.
  const displayedStageIndex =
    streamedText.length > 0 ? copy.streaming.stages.length - 1 : stageIndex;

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
    setStageIndex(0);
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

          if (event === "quota") {
            setRemaining(data.remaining as number);
          } else if (event === "token") {
            setStreamedText((prev) => prev + (data.text as string));
          } else if (event === "regenerando") {
            setRegenerating(true);
            setStageIndex(0);
            setStreamedText("");
          } else if (event === "done") {
            if (data.estado === "completada") {
              setResult({
                consultaId: data.consultaId as string,
                outcome: { estado: "completada", respuesta: data.respuesta as RespuestaIa },
              });
            } else if (data.estado === "sin_fundamento") {
              setResult({
                consultaId: data.consultaId as string,
                outcome: { estado: "sin_fundamento", mensaje: data.mensaje as string },
              });
            } else {
              setResult({ outcome: { estado: "fuera_de_alcance", mensaje: data.mensaje as string } });
            }
            setStep("result");
          } else if (event === "error") {
            setResult({ outcome: { estado: "error", mensaje: data.message as string } });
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
    setStep("form");
  }

  if (step === "disclaimer") {
    return (
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl animate-step-in">
        <Card className="w-full max-w-[36rem] p-xl">
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-md">{copy.disclaimer.heading}</h1>
          <p className="text-body-md text-on-surface-variant whitespace-pre-wrap mb-lg">{copy.disclaimer.text}</p>
          <Button onClick={handleAcceptDisclaimer} disabled={disclaimerAccepted} className="min-w-[9rem]">
            {disclaimerAccepted ? (
              <Check className="w-4 h-4 animate-checkmark-pop" strokeWidth={2.5} />
            ) : (
              copy.disclaimer.accept
            )}
          </Button>
        </Card>
      </main>
    );
  }

  if (step === "consent") {
    return (
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl animate-step-in">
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
      <main className="flex-grow flex flex-col items-center px-margin-mobile md:px-margin-desktop py-3xl max-w-[48rem] mx-auto w-full animate-step-in">
        <h1 className="font-serif text-headline-lg-mobile md:text-display-lg-mobile font-bold text-primary text-center mb-xs">
          {copy.form.heading}
        </h1>
        <p
          key={remaining}
          className={`text-body-sm text-center mb-xl animate-counter-fade ${remaining <= 0 ? "text-error" : "text-on-surface-variant"}`}
        >
          {remaining <= 0 ? copy.form.quotaExhausted : copy.form.quotaRemaining(remaining)}
        </p>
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
            <Button type="submit" disabled={!texto.trim() || transcribing || remaining <= 0}>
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
      <main className="flex-grow flex items-start justify-center px-margin-mobile py-3xl animate-step-in">
        <Card className="w-full max-w-[42rem] p-xl">
          <div className="flex items-center gap-sm text-primary mb-md">
            <Sparkles className="w-5 h-5 animate-gentle-pulse" />
            <span key={displayedStageIndex} className="text-label-md uppercase tracking-widest animate-stage-fade">
              {copy.streaming.stages[displayedStageIndex]}
            </span>
          </div>
          {regenerating && <p className="text-body-sm text-on-surface-variant mb-md">{copy.streaming.regenerando}</p>}
          <p className="text-body-md text-on-surface-variant whitespace-pre-wrap">{streamedText}</p>
        </Card>
      </main>
    );
  }

  if (!result) return null;

  return (
    <ConsultaResultView
      consultaId={result.consultaId}
      outcome={result.outcome}
      onBack={handleNewConsultation}
      backLabel={copy.result.nuevaConsulta}
    />
  );
}
