"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RAMAS_DERECHO, type RamaDerecho } from "@/db/schema";
import { registroProfesional as copy, getRamaDerechoLabel } from "@/lib/copy/profesional";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";

export function RegistroProfesionalForm() {
  const router = useRouter();
  const [dniCuit, setDniCuit] = useState("");
  const [matricula, setMatricula] = useState("");
  const [especialidad, setEspecialidad] = useState<RamaDerecho[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleEspecialidad(rama: RamaDerecho) {
    setEspecialidad((prev) => (prev.includes(rama) ? prev.filter((r) => r !== rama) : [...prev, rama]));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (especialidad.length === 0) {
      setError(copy.especialidadError);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/profesionales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dniCuit, matricula, especialidad }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(typeof data.error === "string" ? data.error : copy.errorGenerico);
      }
      router.push("/perfil");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : copy.errorGenerico);
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-[32rem] p-xl">
      <h1 className="font-serif text-headline-lg font-semibold text-primary mb-md">{copy.heading}</h1>
      <p className="text-body-md text-on-surface-variant mb-lg">{copy.intro}</p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-md">
        <Input
          label={copy.dniCuitLabel}
          name="dniCuit"
          value={dniCuit}
          onChange={(e) => setDniCuit(e.target.value)}
          minLength={7}
          maxLength={20}
          required
        />
        <Input
          label={copy.matriculaLabel}
          name="matricula"
          value={matricula}
          onChange={(e) => setMatricula(e.target.value)}
          minLength={1}
          maxLength={50}
          required
        />

        <div className="flex flex-col gap-xs">
          <span className="text-label-md text-on-surface-variant">{copy.colegioLabel}</span>
          <p className="text-body-md text-on-surface bg-surface-container-low border border-outline-variant rounded px-md py-sm">
            {copy.colegioFijo}
          </p>
        </div>

        <fieldset className="flex flex-col gap-xs">
          <legend className="text-label-md text-on-surface-variant mb-xs">{copy.especialidadLabel}</legend>
          <p className="text-body-sm text-on-surface-variant mb-xs">{copy.especialidadHint}</p>
          <div className="flex flex-col gap-sm">
            {RAMAS_DERECHO.map((rama) => (
              <label
                key={rama}
                className="flex items-center gap-sm bg-surface-container-low border border-outline-variant rounded px-md py-sm cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={especialidad.includes(rama)}
                  onChange={() => toggleEspecialidad(rama)}
                  className="w-4 h-4 accent-primary"
                />
                <span className="text-body-md text-on-surface">{getRamaDerechoLabel(rama)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {error && <p className="text-body-sm text-error">{error}</p>}
        <Button type="submit" disabled={loading} className="mt-sm">
          {loading ? copy.submitting : copy.submit}
        </Button>
      </form>
    </Card>
  );
}
