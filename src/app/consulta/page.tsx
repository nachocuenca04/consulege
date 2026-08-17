import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { ConsultaFlow } from "./ConsultaFlow";
import { TopNavBar } from "@/components/ui/TopNavBar";
import { Footer } from "@/components/ui/Footer";

export default async function ConsultaPage() {
  let actor;
  try {
    actor = await requireRole(["cliente"]);
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      redirect("/login");
    }
    throw err;
  }

  const [profile] = await db
    .select({ consentimientoTransfIntlEn: profiles.consentimientoTransfIntlEn })
    .from(profiles)
    .where(eq(profiles.id, actor.userId))
    .limit(1);

  return (
    <>
      <TopNavBar authed />
      <ConsultaFlow hasConsent={Boolean(profile?.consentimientoTransfIntlEn)} />
      <Footer />
    </>
  );
}
