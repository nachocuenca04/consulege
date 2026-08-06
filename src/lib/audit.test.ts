import { describe, it, expect, vi, beforeEach } from "vitest";

const mockInsertValues = vi.fn();

vi.mock("@/db", () => ({
  db: {
    insert: () => ({ values: mockInsertValues }),
  },
}));

const { logAccess, MotivoRequiredError } = await import("@/lib/audit");

describe("logAccess — need-to-know enforcement", () => {
  beforeEach(() => {
    mockInsertValues.mockReset();
  });

  it("rejects an admin de-anonymizing access with an empty motivo, without writing", async () => {
    await expect(
      logAccess({
        actorId: "admin1",
        actorRole: "admin",
        accion: "read_consulta_full",
        recursoTipo: "consultas",
        motivo: "",
      }),
    ).rejects.toBeInstanceOf(MotivoRequiredError);
    expect(mockInsertValues).not.toHaveBeenCalled();
  });

  it("rejects an admin de-anonymizing access with a whitespace-only motivo", async () => {
    await expect(
      logAccess({
        actorId: "admin1",
        actorRole: "admin",
        accion: "read_profesional_pii",
        recursoTipo: "profesionales",
        motivo: "   ",
      }),
    ).rejects.toBeInstanceOf(MotivoRequiredError);
    expect(mockInsertValues).not.toHaveBeenCalled();
  });

  it("allows and logs an admin de-anonymizing access when motivo is present", async () => {
    await logAccess({
      actorId: "admin1",
      actorRole: "admin",
      accion: "read_consulta_full",
      recursoTipo: "consultas",
      recursoId: "c1",
      motivo: "Reporte de profesional en revisión #42",
    });
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({ motivo: "Reporte de profesional en revisión #42" }),
    );
  });

  it("does not require motivo for a non-de-anonymizing admin action", async () => {
    await logAccess({
      actorId: "admin1",
      actorRole: "admin",
      accion: "list_profiles",
      recursoTipo: "profiles",
    });
    expect(mockInsertValues).toHaveBeenCalledOnce();
  });

  it("does not require motivo for non-admin actors", async () => {
    await logAccess({
      actorId: "cliente1",
      actorRole: "cliente",
      accion: "read_consulta_full",
      recursoTipo: "consultas",
    });
    expect(mockInsertValues).toHaveBeenCalledOnce();
  });
});
