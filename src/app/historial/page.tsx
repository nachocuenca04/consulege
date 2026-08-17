import { redirect } from "next/navigation";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { consultas } from "@/db/schema";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { historial as copy } from "@/lib/copy/historial";
import { getRamaDerechoLabel } from "@/lib/copy/profesional";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { Card } from "@/components/ui/Card";

const ESTADO_BADGE_CLASSES: Record<string, string> = {
  completada: "bg-tertiary-container text-on-tertiary-container",
  sin_fundamento: "bg-surface-container-high text-on-surface-variant",
  fuera_de_alcance: "bg-surface-container-high text-on-surface-variant",
  error: "bg-error-container text-on-error-container",
  procesando: "bg-secondary-container text-on-secondary-container",
};

const PREVIEW_LENGTH = 140;

function previewText(texto: string): string {
  return texto.length > PREVIEW_LENGTH ? `${texto.slice(0, PREVIEW_LENGTH).trimEnd()}…` : texto;
}

export default async function HistorialPage() {
  let actor;
  try {
    actor = await requireRole(["cliente"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw err;
  }

  const rows = await db
    .select({
      id: consultas.id,
      ramaDerecho: consultas.ramaDerecho,
      estado: consultas.estado,
      textoCaso: consultas.textoCaso,
      createdAt: consultas.createdAt,
    })
    .from(consultas)
    .where(eq(consultas.clienteId, actor.userId))
    .orderBy(desc(consultas.createdAt));

  return (
    <>
      <TopNavBar authed />
      <main className="flex-grow px-margin-mobile md:px-margin-desktop py-3xl max-w-[56rem] mx-auto w-full">
        <h1 className="font-serif text-headline-lg font-semibold text-primary mb-xl">{copy.heading}</h1>

        {rows.length === 0 ? (
          <p className="text-body-md text-on-surface-variant">{copy.empty}</p>
        ) : (
          <ul className="flex flex-col gap-md list-none p-0">
            {rows.map((row) => (
              <li key={row.id}>
                <Link href={`/historial/${row.id}`}>
                  <Card className="p-lg hover:border-primary transition-colors">
                    <div className="flex items-center justify-between gap-md mb-sm flex-wrap">
                      <span
                        className={`text-label-sm px-sm py-xs rounded-full uppercase ${ESTADO_BADGE_CLASSES[row.estado] ?? "bg-surface-container-high text-on-surface-variant"}`}
                      >
                        {copy.estadoLabels[row.estado as keyof typeof copy.estadoLabels] ?? row.estado}
                      </span>
                      <span className="text-body-sm text-on-surface-variant">
                        {new Date(row.createdAt).toLocaleDateString("es-AR", {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                    {row.estado !== "fuera_de_alcance" && (
                      <p className="text-label-md text-primary mb-xs">{getRamaDerechoLabel(row.ramaDerecho)}</p>
                    )}
                    <p className="text-body-md text-on-surface-variant">{previewText(row.textoCaso)}</p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
      <Footer />
    </>
  );
}
