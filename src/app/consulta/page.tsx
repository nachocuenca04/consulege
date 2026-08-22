import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { profiles } from "@/db/schema";
import { requireRole, UnauthorizedError } from "@/lib/rbac";
import { checkRateLimit } from "@/lib/rate-limit";
import { CONSULTA_RATE_LIMIT_MAX, CONSULTA_RATE_LIMIT_WINDOW_MS, consultaRateLimitKey } from "@/lib/consultas/rate-limit-config";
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

  const { remaining } = await checkRateLimit(consultaRateLimitKey(actor.userId), {
    max: CONSULTA_RATE_LIMIT_MAX,
    windowMs: CONSULTA_RATE_LIMIT_WINDOW_MS,
  });

  return (
    <>
      <TopNavBar authed />
      <ConsultaFlow hasConsent={Boolean(profile?.consentimientoTransfIntlEn)} remainingConsultas={remaining} />
      <Footer />
    </>
  );
}
