import { redirect } from "next/navigation";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";
import { RegistroProfesionalForm } from "./RegistroProfesionalForm";

export default async function RegistroProfesionalPage() {
  let actor;
  try {
    actor = await requireRole(["cliente", "profesional", "admin"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw err;
  }

  if (actor.role === "profesional") {
    redirect("/perfil");
  }
  if (actor.role === "admin") {
    redirect("/dashboard");
  }

  return (
    <>
      <TopNavBar authed />
      <main className="flex-grow flex items-center justify-center px-margin-mobile py-3xl">
        <RegistroProfesionalForm />
      </main>
      <Footer />
    </>
  );
}
