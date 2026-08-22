import { describe, it, expect, vi, beforeEach } from "vitest";

const mockEmbedQuery = vi.fn();
const mockLimit = vi.fn();
const mockOrderBy = vi.fn(() => ({ limit: mockLimit }));
const mockWhere = vi.fn(() => ({ orderBy: mockOrderBy }));
const mockFrom = vi.fn(() => ({ where: mockWhere }));
const mockSelect = vi.fn(() => ({ from: mockFrom }));

vi.mock("./embed", () => ({ embedQuery: mockEmbedQuery }));
vi.mock("@/db", () => ({ db: { select: mockSelect } }));

const { retrieveRelevantArticles } = await import("./retrieval");

describe("retrieveRelevantArticles", () => {
  beforeEach(() => {
    mockEmbedQuery.mockReset();
    mockLimit.mockReset();
    mockSelect.mockClear();
    mockFrom.mockClear();
    mockWhere.mockClear();
    mockOrderBy.mockClear();
    mockEmbedQuery.mockResolvedValue([0.1, 0.2, 0.3]);
    mockLimit.mockResolvedValue([
      {
        codigo: "Código Civil y Comercial de la Nación",
        articulo: "Art. 1710",
        texto: "...",
        fuenteUrl: "https://...",
        similarity: 0.87,
      },
    ]);
  });

  it("embeds the query text before searching", async () => {
    await retrieveRelevantArticles("mi vecino no me paga el alquiler", "civil_comercial");
    expect(mockEmbedQuery).toHaveBeenCalledWith("mi vecino no me paga el alquiler");
  });

  it("applies the requested topK as the row limit", async () => {
    await retrieveRelevantArticles("consulta", "derecho_consumidor", 3);
    expect(mockLimit).toHaveBeenCalledWith(3);
  });

  it("defaults topK to 5 when not specified", async () => {
    await retrieveRelevantArticles("consulta", "laboral");
    expect(mockLimit).toHaveBeenCalledWith(5);
  });

  it("returns the rows from the query", async () => {
    const result = await retrieveRelevantArticles("consulta", "civil_comercial");
    expect(result).toHaveLength(1);
    expect(result[0].articulo).toBe("Art. 1710");
  });
});
