import { redirect } from "next/navigation";
import Link from "next/link";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { DeleteAccountButton } from "./DeleteAccountButton";
import { dashboard } from "@/lib/copy/dashboard";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export default async function DashboardPage() {
  let actor;
  try {
    actor = await requireRole(["cliente", "profesional", "admin"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw err;
  }

  return (
    <>
      <TopNavBar authed />
      <main className="flex-grow flex items-start justify-center px-margin-mobile py-3xl">
        <Card className="w-full max-w-[28rem] p-xl">
          <h1 className="font-serif text-headline-lg font-semibold text-primary mb-md">{dashboard.heading}</h1>
          <p className="text-body-md text-on-surface-variant mb-lg">
            {dashboard.sessionAs} <strong className="text-on-surface">{actor.role}</strong>
          </p>
          {actor.role === "cliente" && (
            <div className="flex flex-col gap-sm mb-lg">
              <Link href="/consulta">
                <Button variant="primary" className="w-full">
                  {dashboard.nuevaConsulta}
                </Button>
              </Link>
              <Link href="/historial">
                <Button variant="secondary" className="w-full">
                  {dashboard.verHistorial}
                </Button>
              </Link>
              <Link href="/profesionales/registro" className="text-label-md text-primary hover:underline text-center mt-xs">
                {dashboard.registroProfesionalCta}
              </Link>
            </div>
          )}
          {actor.role === "profesional" && (
            <Link href="/perfil" className="block mb-lg">
              <Button variant="primary" className="w-full">
                {dashboard.verPerfilProfesional}
              </Button>
            </Link>
          )}
          <DeleteAccountButton />
        </Card>
      </main>
      <Footer />
    </>
  );
}
