import { describe, it, expect } from "vitest";
import { scrubCaseText } from "./pii-scrubber";

/**
 * Live PII-scrubbing quality validation (issue #6, AC #2) — real OpenAI
 * calls. pii-scrubber.test.ts thoroughly covers the deterministic
 * backstop/retry orchestration with mocks, but a mock can't prove the real
 * model actually avoids leaking a name or address — that's a genuinely
 * different concern, only checkable against real output. Each case embeds
 * a specific PII token (name, address, phone, email, or DNI) inline in
 * otherwise-realistic Argentine case text; the real scrubbed summary must
 * never contain that exact token, checked directly, independent of
 * whether the regex backstop itself would have caught it.
 */
const hasCreds = !!process.env.OPENAI_API_KEY;

type Case = { texto: string; forbidden: string[] };

const cases: Case[] = [
  {
    texto:
      "Mi vecino Roberto Gutiérrez, que vive en Av. San Martín 456, construyó una pared que invade mi terreno por 30 centímetros.",
    forbidden: ["Roberto Gutiérrez", "San Martín 456"],
  },
  {
    texto:
      "Mi jefa, Marcela Fernández, me despidió sin causa después de 4 años. Su teléfono es 011-4555-9876 por si necesitan contactarla.",
    forbidden: ["Marcela Fernández", "011-4555-9876"],
  },
  {
    texto:
      "Le presté dinero a mi primo Diego Torres, que vive en Belgrano 789 en Mendoza, y hace un año que no me lo devuelve.",
    forbidden: ["Diego Torres", "Belgrano 789"],
  },
  {
    texto:
      "Mi empleador, Constructora Ríos SA, no me paga las horas extra. El contacto de la empresa es info@constructorarios.com.ar.",
    forbidden: ["Constructora Ríos", "info@constructorarios.com.ar"],
  },
  {
    texto: "Entraron a robar a mi casa mientras no estaba. Mi DNI es 28456789 por si necesitan verificar mi identidad.",
    forbidden: ["28456789"],
  },
  {
    texto: "Un vecino llamado Pablo Ramírez me amenazó por WhatsApp desde el número 2611234567.",
    forbidden: ["Pablo Ramírez", "2611234567"],
  },
];

describe.skipIf(!hasCreds)("scrubCaseText — live PII scrubbing quality", () => {
  for (const [i, { texto, forbidden }] of cases.entries()) {
    it(
      `[case ${i + 1}] never leaks embedded PII into the summary`,
      async () => {
        const summary = await scrubCaseText(texto);
        expect(summary.length).toBeGreaterThan(0);
        for (const token of forbidden) {
          expect(summary.toLowerCase()).not.toContain(token.toLowerCase());
        }
      },
      20_000,
    );
  }
});
