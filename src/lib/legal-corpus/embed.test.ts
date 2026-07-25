import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockCreate = vi.fn();

vi.mock("openai", () => ({
  default: class MockOpenAI {
    embeddings = { create: mockCreate };
  },
}));

describe("embedTexts", () => {
  const originalKey = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    mockCreate.mockReset();
    process.env.OPENAI_API_KEY = "test-key";
  });

  afterEach(() => {
    process.env.OPENAI_API_KEY = originalKey;
  });

  it("throws a clear error when OPENAI_API_KEY is not set", async () => {
    delete process.env.OPENAI_API_KEY;
    vi.resetModules();
    const { embedTexts } = await import("./embed");
    await expect(embedTexts(["hola"])).rejects.toThrow(/OPENAI_API_KEY is not set/);
  });

  it("returns an empty array for empty input without calling the API", async () => {
    vi.resetModules();
    const { embedTexts } = await import("./embed");
    const result = await embedTexts([]);
    expect(result).toEqual([]);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it("batches requests larger than the batch size limit into multiple API calls", async () => {
    vi.resetModules();
    const { embedTexts } = await import("./embed");
    mockCreate.mockImplementation(async ({ input }: { input: string[] }) => ({
      data: input.map((_, i) => ({ embedding: [i] })),
    }));

    const texts = Array.from({ length: 150 }, (_, i) => `texto ${i}`);
    const result = await embedTexts(texts);

    expect(mockCreate).toHaveBeenCalledTimes(2); // 100 + 50
    expect(result).toHaveLength(150);
  });

  it("passes the configured model and dimensions to the API", async () => {
    vi.resetModules();
    const { embedTexts } = await import("./embed");
    mockCreate.mockResolvedValue({ data: [{ embedding: [0.1, 0.2] }] });

    await embedTexts(["hola"]);

    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ model: "text-embedding-3-small", dimensions: 1536 }),
    );
  });
});
