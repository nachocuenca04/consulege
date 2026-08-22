import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();

vi.mock("@/lib/openai/chat-client", () => ({
  getOpenAIChatClient: () => ({ chat: { completions: { create: mockCreate } } }),
  CLASSIFIER_MODEL: "gpt-5.4-mini",
}));

const { classifyBranch } = await import("./branch-classifier");

function structuredResponse(ramaDerecho: unknown) {
  return {
    choices: [{ message: { content: JSON.stringify({ rama_derecho: ramaDerecho }) } }],
  };
}

describe("classifyBranch", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("classifies a labor case as laboral", async () => {
    mockCreate.mockResolvedValue(structuredResponse("laboral"));
    const result = await classifyBranch("Mi jefe me echó sin causa después de 5 años trabajando.");
    expect(result).toBe("laboral");
  });

  it("classifies a civil/commercial case as civil_comercial", async () => {
    mockCreate.mockResolvedValue(structuredResponse("civil_comercial"));
    const result = await classifyBranch("Mi vecino no me paga el alquiler hace 3 meses.");
    expect(result).toBe("civil_comercial");
  });

  it("classifies a consumer-protection case as derecho_consumidor", async () => {
    mockCreate.mockResolvedValue(structuredResponse("derecho_consumidor"));
    const result = await classifyBranch("Compré un producto con garantía y la tienda no me lo quiere cambiar.");
    expect(result).toBe("derecho_consumidor");
  });

  it("classifies a family-law case as derecho_familia", async () => {
    mockCreate.mockResolvedValue(structuredResponse("derecho_familia"));
    const result = await classifyBranch("Me quiero divorciar y no sé qué pasos seguir.");
    expect(result).toBe("derecho_familia");
  });

  it("classifies a criminal case as fuera_de_alcance", async () => {
    mockCreate.mockResolvedValue(structuredResponse("fuera_de_alcance"));
    const result = await classifyBranch("Me robaron el auto y quiero hacer la denuncia.");
    expect(result).toBe("fuera_de_alcance");
  });

  it("classifies an unsupported case as fuera_de_alcance", async () => {
    mockCreate.mockResolvedValue(structuredResponse("fuera_de_alcance"));
    const result = await classifyBranch("Necesito ayuda con una declaración de impuestos.");
    expect(result).toBe("fuera_de_alcance");
  });

  it("forwards the case text verbatim and trusts the model's judgment on an ambiguous case", async () => {
    mockCreate.mockResolvedValue(structuredResponse("fuera_de_alcance"));
    const textoCaso = "Tengo un problema con mi ex socio y también con mi ex empleador, no sé por dónde empezar.";
    const result = await classifyBranch(textoCaso);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: expect.arrayContaining([{ role: "user", content: textoCaso }]),
        response_format: expect.objectContaining({
          type: "json_schema",
          json_schema: expect.objectContaining({ strict: true }),
        }),
      }),
    );
    expect(result).toBe("fuera_de_alcance");
  });

  it("throws when the model returns an unexpected rama_derecho value", async () => {
    mockCreate.mockResolvedValue(structuredResponse("tributario"));
    await expect(classifyBranch("consulta ambigua")).rejects.toThrow(/Rama de derecho inesperada/);
  });

  it("throws when the response contains no content", async () => {
    mockCreate.mockResolvedValue({ choices: [{ message: { content: null } }] });
    await expect(classifyBranch("consulta")).rejects.toThrow(/no devolvió un resultado válido/);
  });
});
