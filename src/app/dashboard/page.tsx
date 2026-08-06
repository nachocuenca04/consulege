import { redirect } from "next/navigation";
import { requireRole, UnauthorizedError } from "@/lib/rbac";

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
    <main style={{ maxWidth: 400, margin: "4rem auto", fontFamily: "sans-serif" }}>
      <h1>Panel</h1>
      <p>
        Sesión iniciada como: <strong>{actor.role}</strong>
      </p>
    </main>
  );
}
