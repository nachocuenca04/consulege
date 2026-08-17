import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireRole = vi.fn();
const mockLogAccess = vi.fn();
const mockReturning = vi.fn();
const mockWhere = vi.fn(() => ({ returning: mockReturning }));
const mockDelete = vi.fn(() => ({ where: mockWhere }));

vi.mock("@/lib/rbac", () => ({
  requireRole: mockRequireRole,
  guardResponse: () => null,
}));
vi.mock("@/lib/audit", () => ({ logAccess: mockLogAccess }));
vi.mock("@/db", () => ({ db: { delete: mockDelete } }));

const { DELETE } = await import("./route");

function ctx(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe("DELETE /api/consultas/[id]", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockLogAccess.mockReset();
    mockReturning.mockReset();
    mockRequireRole.mockResolvedValue({ userId: "u1", role: "cliente" });
  });

  it("deletes and logs when the caller owns the consulta", async () => {
    mockReturning.mockResolvedValue([{ id: "c1" }]);

    const response = await DELETE(new Request("http://localhost/api/consultas/c1"), ctx("c1"));

    expect(response.status).toBe(200);
    expect(mockLogAccess).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: "u1", accion: "delete_consulta", recursoId: "c1" }),
    );
  });

  it("returns 404 and never logs when the row doesn't belong to the caller (or doesn't exist)", async () => {
    // The where() clause filters on clienteId too, so a non-owned or
    // nonexistent consulta both surface here as "nothing returned" — the
    // delete's WHERE never matches a row it shouldn't.
    mockReturning.mockResolvedValue([]);

    const response = await DELETE(new Request("http://localhost/api/consultas/c1"), ctx("c1"));

    expect(response.status).toBe(404);
    expect(mockLogAccess).not.toHaveBeenCalled();
  });
});
