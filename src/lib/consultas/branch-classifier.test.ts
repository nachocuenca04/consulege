import { describe, it, expect, vi, beforeEach } from "vitest";

const mockCreate = vi.fn();

vi.mock("@/lib/anthropic/client", () => ({
  getAnthropicClient: () => ({ messages: { create: mockCreate } }),
  CLASSIFIER_MODEL: "claude-haiku-4-5",
}));

const { classifyBranch } = await import("./branch-classifier");

function toolUseResponse(ramaDerecho: unknown) {
  return {
    content: [
      { type: "tool_use", id: "toolu_1", name: "clasificar_rama", input: { rama_derecho: ramaDerecho } },
    ],
  };
}

describe("classifyBranch", () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  it("classifies a labor case as laboral", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("laboral"));
    const result = await classifyBranch("Mi jefe me echó sin causa después de 5 años trabajando.");
    expect(result).toBe("laboral");
  });

  it("classifies a civil/commercial case as civil_comercial", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("civil_comercial"));
    const result = await classifyBranch("Mi vecino no me paga el alquiler hace 3 meses.");
    expect(result).toBe("civil_comercial");
  });

  it("classifies a criminal case as penal", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("penal"));
    const result = await classifyBranch("Me robaron el auto y quiero hacer la denuncia.");
    expect(result).toBe("penal");
  });

  it("classifies an unsupported case as fuera_de_alcance", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("fuera_de_alcance"));
    const result = await classifyBranch("Necesito ayuda con una declaración de impuestos.");
    expect(result).toBe("fuera_de_alcance");
  });

  it("forwards the case text verbatim and trusts the model's judgment on an ambiguous case", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("fuera_de_alcance"));
    const textoCaso = "Tengo un problema con mi ex socio y también con mi ex empleador, no sé por dónde empezar.";
    const result = await classifyBranch(textoCaso);
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [{ role: "user", content: textoCaso }],
        tool_choice: { type: "tool", name: "clasificar_rama" },
      }),
    );
    expect(result).toBe("fuera_de_alcance");
  });

  it("throws when the model returns an unexpected rama_derecho value", async () => {
    mockCreate.mockResolvedValue(toolUseResponse("tributario"));
    await expect(classifyBranch("consulta ambigua")).rejects.toThrow(/Rama de derecho inesperada/);
  });

  it("throws when the response contains no tool_use block", async () => {
    mockCreate.mockResolvedValue({ content: [{ type: "text", text: "no sé" }] });
    await expect(classifyBranch("consulta")).rejects.toThrow(/no devolvió un resultado válido/);
  });
});
