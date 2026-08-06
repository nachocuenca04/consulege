import type { RamaDerecho } from "@/db/schema";

/**
 * Directory-suggestion seam for issue #6 (verified-professional directory +
 * consent referral) — not built yet. Called from generate-response.ts's
 * `sin_fundamento` path per issue #4's explicit requirement: branch
 * detection succeeded even though citation grounding failed, so a
 * professional referral is still appropriate. No-op until #6 lands.
 */
export async function suggestDirectory(
  consultaId: string,
  ramaDerecho: RamaDerecho,
): Promise<void> {
  void consultaId;
  void ramaDerecho;
}
