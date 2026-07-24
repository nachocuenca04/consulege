import { describe, it, expect } from "vitest";
import { decodeInfolegHtml } from "./decode-infoleg";

describe("decodeInfolegHtml", () => {
  it("decodes the em-dash byte (0x97) as a real em-dash, not a C1 control character", () => {
    const bytes = Buffer.from([0x41, 0x97, 0x42]); // "A" + em-dash byte + "B"
    expect(decodeInfolegHtml(bytes)).toBe("A—B");
  });

  it("decodes smart quotes (0x91-0x94) correctly", () => {
    const bytes = Buffer.from([0x91, 0x92, 0x93, 0x94]);
    expect(decodeInfolegHtml(bytes)).toBe("‘’“”");
  });

  it("leaves ASCII untouched", () => {
    const bytes = Buffer.from("ARTICULO 1 Fuentes de regulacion", "ascii");
    expect(decodeInfolegHtml(bytes)).toBe("ARTICULO 1 Fuentes de regulacion");
  });

  it("decodes Latin-1 supplement (accented Spanish characters) the same as plain Latin-1, since CP1252 and Latin-1 agree there", () => {
    // í = 0xED, ñ = 0xF1, á = 0xE1 in both CP1252 and Latin-1
    const bytes = Buffer.from([0xed, 0xf1, 0xe1]);
    expect(decodeInfolegHtml(bytes)).toBe("íñá");
  });

  it("leaves unassigned CP1252 bytes (0x81, 0x8D, 0x8F, 0x90, 0x9D) as their Latin-1 fallback rather than throwing", () => {
    const bytes = Buffer.from([0x81, 0x8d, 0x8f, 0x90, 0x9d]);
    expect(() => decodeInfolegHtml(bytes)).not.toThrow();
    expect(decodeInfolegHtml(bytes).length).toBe(5);
  });
});
