import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profesionales, profiles } from "@/db/schema";
import { requireRole, UnauthorizedError, ForbiddenError } from "@/lib/rbac";
import { perfilProfesional as copy, getRamaDerechoLabel } from "@/lib/copy/profesional";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { Card } from "@/components/ui/Card";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";

export default async function PerfilProfesionalPage() {
  let actor;
  try {
    actor = await requireRole(["profesional"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    if (err instanceof ForbiddenError) {
      redirect("/dashboard");
    }
    throw err;
  }

  const [row] = await db
    .select({
      colegio: profesionales.colegio,
      especialidad: profesionales.especialidad,
      estadoVerificacion: profesionales.estadoVerificacion,
      revalidaEn: profesionales.revalidaEn,
      nombre: profiles.nombre,
    })
    .from(profesionales)
    .innerJoin(profiles, eq(profesionales.userId, profiles.id))
    .where(eq(profesionales.userId, actor.userId))
    .limit(1);

  return (
    <>
      <TopNavBar authed />
      <main className="flex-grow flex items-start justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[32rem] p-xl">
          {row.estadoVerificacion === "verificado" && (
            <div className="mb-md">
              <VerifiedBadge />
            </div>
          )}
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-lg">{row.nombre}</h1>

          {row.estadoVerificacion === "pendiente" && (
            <div className="bg-secondary-container/30 border border-secondary rounded-lg p-md mb-lg">
              <p className="text-label-md text-secondary mb-xs">{copy.estado.pendiente}</p>
              <p className="text-body-sm text-on-surface-variant">{copy.estado.pendienteDetalle}</p>
            </div>
          )}

          {row.estadoVerificacion === "rechazado" && (
            <div className="bg-error-container/40 border border-error rounded-lg p-md mb-lg">
              <p className="text-label-md text-error mb-xs">{copy.estado.rechazado}</p>
              <p className="text-body-sm text-on-surface-variant">{copy.estado.rechazadoDetalle}</p>
            </div>
          )}

          <dl className="flex flex-col gap-md">
            <div>
              <dt className="text-label-md text-on-surface-variant">{copy.colegio}</dt>
              <dd className="text-body-md text-on-surface">{row.colegio}</dd>
            </div>
            <div>
              <dt className="text-label-md text-on-surface-variant">{copy.especialidad}</dt>
              <dd className="text-body-md text-on-surface">
                {row.especialidad.map((rama) => getRamaDerechoLabel(rama)).join(", ")}
              </dd>
            </div>
            {row.estadoVerificacion === "verificado" && row.revalidaEn && (
              <div>
                <dt className="text-label-md text-on-surface-variant">{copy.revalidaEn}</dt>
                <dd className="text-body-md text-on-surface">{row.revalidaEn}</dd>
              </div>
            )}
          </dl>
        </Card>
      </main>
      <Footer />
    </>
  );
}
