import { redirect } from "next/navigation";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { DeleteAccountButton } from "./DeleteAccountButton";
import { dashboard } from "@/lib/copy/dashboard";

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
      <h1>{dashboard.heading}</h1>
      <p>
        {dashboard.sessionAs} <strong>{actor.role}</strong>
      </p>
      <DeleteAccountButton />
    </main>
  );
}
