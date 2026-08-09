import { describe, it, expect, vi, beforeEach } from "vitest";
import { findSuspiciousPatterns } from "./pii-scrubber";

const mockCreate = vi.fn();

vi.mock("@/lib/openai/chat-client", () => ({
  getOpenAIChatClient: () => ({ chat: { completions: { create: mockCreate } } }),
  GENERATION_MODEL: "gpt-5.5",
}));

const { scrubCaseText, PiiScrubFailedError } = await import("./pii-scrubber");

function chatResponse(content: string) {
  return { choices: [{ message: { content } }] };
}

describe("findSuspiciousPatterns", () => {
  it("finds no patterns in clean legal-summary text", () => {
    const text = "Se trata de un conflicto de locación por falta de pago de dos períodos consecutivos.";
    expect(findSuspiciousPatterns(text)).toEqual([]);
  });

  it("finds an email address", () => {
    const text = "Contactar a juan.perez@example.com para más detalles.";
    expect(findSuspiciousPatterns(text)).toContain("juan.perez@example.com");
  });

  it("finds a dashed phone number", () => {
    const text = "El teléfono de contacto es 011-4555-1234.";
    const hits = findSuspiciousPatterns(text);
    expect(hits.length).toBeGreaterThan(0);
  });

  it("finds a phone number with spaces and parens", () => {
    const text = "Llamar al (011) 4555 1234 durante la tarde.";
    const hits = findSuspiciousPatterns(text);
    expect(hits.length).toBeGreaterThan(0);
  });

  it("finds a DNI-shaped 8-digit run", () => {
    const text = "El DNI del interesado es 30123456.";
    const hits = findSuspiciousPatterns(text);
    expect(hits.length).toBeGreaterThan(0);
  });

  it("does NOT flag a short article reference", () => {
    const text = "El caso encuadra en el art. 1219 del Código Civil y Comercial.";
    expect(findSuspiciousPatterns(text)).toEqual([]);
  });

  it("does NOT flag a vague timeframe mention", () => {
    const text = "El conflicto comenzó hace 3 meses y continúa desde hace 5 años en otra forma.";
    expect(findSuspiciousPatterns(text)).toEqual([]);
  });

  it("finds multiple distinct patterns in the same text", () => {
    const text = "Escribir a contacto@estudio.com o llamar al 011-4555-1234.";
    const hits = findSuspiciousPatterns(text);
    expect(hits.length).toBeGreaterThanOrEqual(2);
  });
});

describe("scrubCaseText", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("returns the first-attempt summary when it's already clean", async () => {
    mockCreate.mockResolvedValueOnce(
      chatResponse("Conflicto por falta de pago de alquiler durante varios meses consecutivos."),
    );
    const result = await scrubCaseText("Mi vecino Juan Pérez de Belgrano 123 no me paga el alquiler.");
    expect(result).toBe("Conflicto por falta de pago de alquiler durante varios meses consecutivos.");
    expect(mockCreate).toHaveBeenCalledTimes(1);
  });

  it("retries once with corrective feedback when the first attempt leaks a pattern, then succeeds", async () => {
    mockCreate
      .mockResolvedValueOnce(chatResponse("Contactar al locador al 011-4555-1234 para coordinar."))
      .mockResolvedValueOnce(chatResponse("Conflicto de locación por falta de pago reiterada."));

    const result = await scrubCaseText("texto de caso");

    expect(result).toBe("Conflicto de locación por falta de pago reiterada.");
    expect(mockCreate).toHaveBeenCalledTimes(2);
    const secondCallArgs = mockCreate.mock.calls[1][0];
    expect(secondCallArgs.messages.some((m: { content: string }) => m.content.includes("todavía contenía"))).toBe(
      true,
    );
  });

  it("throws PiiScrubFailedError when the retry also leaks a pattern", async () => {
    mockCreate
      .mockResolvedValueOnce(chatResponse("Contacto: juan@example.com"))
      .mockResolvedValueOnce(chatResponse("Seguir contactando a maria@example.com"));

    await expect(scrubCaseText("texto de caso")).rejects.toThrow(PiiScrubFailedError);
    expect(mockCreate).toHaveBeenCalledTimes(2);
  });
});
