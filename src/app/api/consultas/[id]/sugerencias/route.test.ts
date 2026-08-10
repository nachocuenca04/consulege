import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireRole = vi.fn();
const mockFindSuggestedProfesionales = vi.fn();
const mockLimit = vi.fn();
const mockWhere = vi.fn(() => ({ limit: mockLimit }));
const mockFrom = vi.fn(() => ({ where: mockWhere }));
const mockSelect = vi.fn(() => ({ from: mockFrom }));

vi.mock("@/lib/rbac", () => ({
  requireRole: mockRequireRole,
  guardResponse: () => null,
}));
vi.mock("@/lib/consultas/directory-suggestion", () => ({
  findSuggestedProfesionales: mockFindSuggestedProfesionales,
}));
vi.mock("@/db", () => ({ db: { select: mockSelect } }));

const { GET } = await import("./route");

function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("GET /api/consultas/[id]/sugerencias", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockFindSuggestedProfesionales.mockReset();
    mockLimit.mockReset();
    mockRequireRole.mockResolvedValue({ userId: "u1", role: "cliente" });
    mockFindSuggestedProfesionales.mockResolvedValue([{ id: "p1", colegio: "Colegio X", especialidad: ["laboral"] }]);
  });

  it("returns suggestions for a completada consulta", async () => {
    mockLimit.mockResolvedValue([{ clienteId: "u1", estado: "completada", ramaDerecho: "laboral" }]);

    const response = await GET(new Request("http://localhost/api/consultas/c1/sugerencias"), ctx("c1"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.sugerencias).toHaveLength(1);
    expect(mockFindSuggestedProfesionales).toHaveBeenCalledWith("laboral");
  });

  it("returns suggestions for a sin_fundamento consulta too (AC #5) — same path as completada", async () => {
    mockLimit.mockResolvedValue([{ clienteId: "u1", estado: "sin_fundamento", ramaDerecho: "laboral" }]);

    const response = await GET(new Request("http://localhost/api/consultas/c1/sugerencias"), ctx("c1"));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.sugerencias).toHaveLength(1);
    expect(mockFindSuggestedProfesionales).toHaveBeenCalledWith("laboral");
  });

  it("rejects a fuera_de_alcance consulta — no real rama to suggest against", async () => {
    mockLimit.mockResolvedValue([{ clienteId: "u1", estado: "fuera_de_alcance", ramaDerecho: "fuera_de_alcance" }]);

    const response = await GET(new Request("http://localhost/api/consultas/c1/sugerencias"), ctx("c1"));

    expect(response.status).toBe(400);
    expect(mockFindSuggestedProfesionales).not.toHaveBeenCalled();
  });

  it("rejects a still-processing consulta", async () => {
    mockLimit.mockResolvedValue([{ clienteId: "u1", estado: "procesando", ramaDerecho: "laboral" }]);

    const response = await GET(new Request("http://localhost/api/consultas/c1/sugerencias"), ctx("c1"));

    expect(response.status).toBe(400);
    expect(mockFindSuggestedProfesionales).not.toHaveBeenCalled();
  });

  it("returns 404 when the consulta belongs to a different client", async () => {
    mockLimit.mockResolvedValue([{ clienteId: "other-user", estado: "completada", ramaDerecho: "laboral" }]);

    const response = await GET(new Request("http://localhost/api/consultas/c1/sugerencias"), ctx("c1"));

    expect(response.status).toBe(404);
    expect(mockFindSuggestedProfesionales).not.toHaveBeenCalled();
  });
});
