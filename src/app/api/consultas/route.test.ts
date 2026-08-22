import { describe, it, expect, vi, beforeEach } from "vitest";

const mockRequireRole = vi.fn();
const mockCheckRateLimit = vi.fn();
const mockRecordRateLimitEvent = vi.fn();
const mockClassifyBranch = vi.fn();
const mockGenerateResponse = vi.fn();
const mockLogAccess = vi.fn();
const mockLimit = vi.fn();
const mockWhere = vi.fn(() => ({ limit: mockLimit }));
const mockFrom = vi.fn(() => ({ where: mockWhere }));
const mockSelect = vi.fn(() => ({ from: mockFrom }));
const mockReturning = vi.fn();
const mockInsertValues = vi.fn(() => ({ returning: mockReturning }));
const mockInsert = vi.fn(() => ({ values: mockInsertValues }));
const mockUpdateWhere = vi.fn();
const mockUpdateSet = vi.fn(() => ({ where: mockUpdateWhere }));
const mockUpdate = vi.fn(() => ({ set: mockUpdateSet }));

vi.mock("@/lib/rbac", () => ({
  requireRole: mockRequireRole,
  guardResponse: () => null,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: mockCheckRateLimit,
  recordRateLimitEvent: mockRecordRateLimitEvent,
}));
vi.mock("@/lib/consultas/branch-classifier", () => ({
  classifyBranch: mockClassifyBranch,
}));
vi.mock("@/lib/consultas/generate-response", () => ({
  generateResponse: mockGenerateResponse,
}));
vi.mock("@/lib/audit", () => ({ logAccess: mockLogAccess }));
vi.mock("@/db", () => ({
  db: { select: mockSelect, insert: mockInsert, update: mockUpdate },
}));

const { POST } = await import("./route");

function jsonRequest(body: unknown) {
  return new Request("http://localhost/api/consultas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Drains an SSE Response body so async work inside the stream's start() completes. */
async function drainStream(response: Response): Promise<string> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
  }
  return text;
}

describe("POST /api/consultas — rate limit gate", () => {
  beforeEach(() => {
    mockRequireRole.mockReset();
    mockCheckRateLimit.mockReset();
    mockRecordRateLimitEvent.mockReset();
    mockClassifyBranch.mockReset();
    mockGenerateResponse.mockReset();
    mockLogAccess.mockReset();
    mockLimit.mockReset();
    mockReturning.mockReset();
    mockInsertValues.mockClear();
    mockInsert.mockClear();
    mockUpdateWhere.mockReset();
    mockUpdateSet.mockClear();
    mockUpdate.mockClear();

    mockRequireRole.mockResolvedValue({ userId: "u1", role: "cliente" });
    // Consent already granted, so the flow reaches the rate-limit check.
    mockLimit.mockResolvedValue([{ consentimientoTransfIntlEn: new Date() }]);
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 4 });
    mockReturning.mockResolvedValue([{ id: "consulta-1" }]);
    mockUpdateWhere.mockResolvedValue(undefined);
  });

  it("returns 429 and never calls the classifier when the daily limit is reached", async () => {
    mockCheckRateLimit.mockResolvedValue({ allowed: false, remaining: 0 });

    const response = await POST(jsonRequest({ texto: "Mi vecino no me paga el alquiler." }));

    expect(response.status).toBe(429);
    const body = await response.json();
    expect(body.error).toMatch(/límite/i);

    expect(mockRecordRateLimitEvent).not.toHaveBeenCalled();
    expect(mockClassifyBranch).not.toHaveBeenCalled();
  });

  it("proceeds to classification when under the limit", async () => {
    mockClassifyBranch.mockResolvedValue("civil_comercial");
    mockGenerateResponse.mockResolvedValue({ estado: "sin_fundamento", respuestaIa: null });

    const response = await POST(jsonRequest({ texto: "Mi vecino no me paga el alquiler." }));

    expect(response.headers.get("Content-Type")).toBe("text/event-stream");
    const text = await drainStream(response);
    expect(mockRecordRateLimitEvent).toHaveBeenCalledWith("consulta:u1");
    expect(mockClassifyBranch).toHaveBeenCalledWith("Mi vecino no me paga el alquiler.");
    // consultaId is exposed in the done payload (issue #6) so the client can
    // fetch directory suggestions for sin_fundamento outcomes too.
    expect(text).toContain('"consultaId":"consulta-1"');
  });

  it("emits the post-submission remaining quota as the first SSE event", async () => {
    mockCheckRateLimit.mockResolvedValue({ allowed: true, remaining: 4 });
    mockClassifyBranch.mockResolvedValue("civil_comercial");
    mockGenerateResponse.mockResolvedValue({ estado: "sin_fundamento", respuestaIa: null });

    const response = await POST(jsonRequest({ texto: "Mi vecino no me paga el alquiler." }));
    const text = await drainStream(response);

    // remaining was 4 *before* this submission's slot was recorded.
    expect(text.indexOf("event: quota")).toBe(0);
    expect(text).toContain('"remaining":3');
  });

  it("blocks with CONSENT_REQUIRED and never checks the rate limit when consent is missing", async () => {
    mockLimit.mockResolvedValue([{ consentimientoTransfIntlEn: null }]);

    const response = await POST(jsonRequest({ texto: "Mi vecino no me paga el alquiler." }));

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.error).toBe("CONSENT_REQUIRED");
    expect(mockCheckRateLimit).not.toHaveBeenCalled();
    expect(mockClassifyBranch).not.toHaveBeenCalled();
  });

  it("dispatches an unsupported branch to fuera_de_alcance without calling generateResponse", async () => {
    mockClassifyBranch.mockResolvedValue("fuera_de_alcance");

    const response = await POST(jsonRequest({ texto: "Necesito ayuda con mis impuestos." }));
    const text = await drainStream(response);

    expect(mockGenerateResponse).not.toHaveBeenCalled();
    expect(mockInsertValues).toHaveBeenCalledWith(
      expect.objectContaining({ ramaDerecho: "fuera_de_alcance", estado: "fuera_de_alcance" }),
    );
    expect(text).toContain('event: done');
    expect(text).toContain('"estado":"fuera_de_alcance"');
  });
});
