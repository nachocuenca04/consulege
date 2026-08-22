/** Shared by POST /api/consultas, POST /api/transcribir, and the consulta
 * page's initial remaining-quota display — all three must agree on the same
 * window/max/key or the displayed count would drift from what's enforced. */
export const CONSULTA_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000;
export const CONSULTA_RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_CONSULTAS_PER_DAY ?? 5);

export function consultaRateLimitKey(userId: string): string {
  return `consulta:${userId}`;
}
