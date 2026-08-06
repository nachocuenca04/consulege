import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
const mockSelect = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    auth: { getUser: mockGetUser },
  }),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: mockSelect,
        }),
      }),
    }),
  },
}));

const { requireRole, UnauthorizedError, ForbiddenError } = await import("@/lib/rbac");

describe("requireRole", () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockSelect.mockReset();
  });

  it("throws UnauthorizedError when there is no session", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } });
    await expect(requireRole(["admin"])).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("throws UnauthorizedError when the session has no matching profile row", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockSelect.mockResolvedValue([]);
    await expect(requireRole(["admin"])).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("throws ForbiddenError when cliente hits an admin-only route", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockSelect.mockResolvedValue([{ role: "cliente" }]);
    await expect(requireRole(["admin"])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws ForbiddenError when profesional hits an admin-only route", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockSelect.mockResolvedValue([{ role: "profesional" }]);
    await expect(requireRole(["admin"])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("allows admin through an admin-only route", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockSelect.mockResolvedValue([{ role: "admin" }]);
    const actor = await requireRole(["admin"]);
    expect(actor).toEqual({ userId: "u1", role: "admin" });
  });

  it("allows cliente through a route open to all authenticated roles", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } } });
    mockSelect.mockResolvedValue([{ role: "cliente" }]);
    const actor = await requireRole(["cliente", "profesional", "admin"]);
    expect(actor).toEqual({ userId: "u1", role: "cliente" });
  });
});
