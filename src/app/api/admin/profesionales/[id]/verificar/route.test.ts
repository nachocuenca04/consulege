import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireRole = vi.fn();
const mockLogAccess = vi.fn();
const mockSelectLimit = vi.fn();
const mockUpdateReturning = vi.fn();

vi.mock("@/lib/rbac", () => ({
  requireRole: mockRequireRole,
  guardResponse: (err: unknown) => {
    if (err instanceof Error && err.name === "UnauthorizedError") {
      return Response.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof Error && err.name === "ForbiddenError") {
      return Response.json({ error: err.message }, { status: 403 });
    }
    return null;
  },
}));

vi.mock("@/lib/audit", () => ({ logAccess: mockLogAccess }));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockSelectLimit,
        }),
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: mockUpdateReturning,
        }),
      }),
    }),
  },
}));

const { POST } = await import("./route");

function makeCtx(id: string) {
  return { params: Promise.resolve({ id }) } as never;
}

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/admin/profesionales/x/verificar", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/profesionales/:id/verificar — state machine", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockLogAccess.mockReset();
    mockSelectLimit.mockReset();
    mockUpdateReturning.mockReset();
    mockRequireRole.mockResolvedValue({ userId: "admin1", role: "admin" });
  });

  it("transitions pendiente -> verificado on approval", async () => {
    mockSelectLimit.mockResolvedValue([{ estadoVerificacion: "pendiente" }]);
    mockUpdateReturning.mockResolvedValue([{ id: "p1", estadoVerificacion: "verificado" }]);

    const res = await POST(makeRequest({ aprobado: true }), makeCtx("p1"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.estadoVerificacion).toBe("verificado");
  });

  it("transitions pendiente -> rechazado on rejection", async () => {
    mockSelectLimit.mockResolvedValue([{ estadoVerificacion: "pendiente" }]);
    mockUpdateReturning.mockResolvedValue([{ id: "p1", estadoVerificacion: "rechazado" }]);

    const res = await POST(makeRequest({ aprobado: false }), makeCtx("p1"));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.estadoVerificacion).toBe("rechazado");
  });

  it("rejects a transition from verificado (already-decided records can't be re-verified)", async () => {
    mockSelectLimit.mockResolvedValue([{ estadoVerificacion: "verificado" }]);

    const res = await POST(makeRequest({ aprobado: true }), makeCtx("p1"));

    expect(res.status).toBe(409);
    expect(mockUpdateReturning).not.toHaveBeenCalled();
  });

  it("rejects a transition from rechazado", async () => {
    mockSelectLimit.mockResolvedValue([{ estadoVerificacion: "rechazado" }]);

    const res = await POST(makeRequest({ aprobado: true }), makeCtx("p1"));

    expect(res.status).toBe(409);
    expect(mockUpdateReturning).not.toHaveBeenCalled();
  });

  it("returns 404 for a non-existent record", async () => {
    mockSelectLimit.mockResolvedValue([]);

    const res = await POST(makeRequest({ aprobado: true }), makeCtx("nope"));

    expect(res.status).toBe(404);
  });

  it("returns 403 when a non-admin calls it", async () => {
    mockRequireRole.mockImplementation(() => {
      const err = new Error("Rol 'cliente' no autorizado");
      err.name = "ForbiddenError";
      throw err;
    });

    const res = await POST(makeRequest({ aprobado: true }), makeCtx("p1"));

    expect(res.status).toBe(403);
  });
});
