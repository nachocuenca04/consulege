"use client";

import { useRouter } from "next/navigation";
import { ConsultaResultView, type ConsultaOutcome } from "@/components/consulta/ConsultaResultView";
import { historial as copy } from "@/lib/copy/historial";

export function HistorialDetailClient({ consultaId, outcome }: { consultaId: string; outcome: ConsultaOutcome }) {
  const router = useRouter();

  return (
    <ConsultaResultView
      consultaId={consultaId}
      outcome={outcome}
      onBack={() => router.push("/historial")}
      backLabel={copy.volver}
    />
  );
}
