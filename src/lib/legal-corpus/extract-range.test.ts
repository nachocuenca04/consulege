import { describe, it, expect } from "vitest";
import { extractSubstantiveRange, BoundaryMarkerNotFoundError } from "./extract-range";

describe("extractSubstantiveRange", () => {
  const doc = "PREAMBLE junk\nANEXO I\nreal content here\nANEXO II\ntrailing junk";

  it("cuts everything before startMarker and at/after endMarker", () => {
    expect(extractSubstantiveRange(doc, { startMarker: "ANEXO I", endMarker: "ANEXO II" })).toBe(
      "ANEXO I\nreal content here\n",
    );
  });

  it("defaults to the start of the document when startMarker is omitted", () => {
    expect(extractSubstantiveRange(doc, { endMarker: "ANEXO II" })).toBe(
      "PREAMBLE junk\nANEXO I\nreal content here\n",
    );
  });

  it("defaults to the end of the document when endMarker is omitted", () => {
    expect(extractSubstantiveRange(doc, { startMarker: "ANEXO I" })).toBe(
      "ANEXO I\nreal content here\nANEXO II\ntrailing junk",
    );
  });

  it("uses the LAST occurrence of endMarker, not the first (documents reference it early as a nav link too)", () => {
    const withEarlyMention =
      "Ver Antecedentes Normativos (link)\nreal content\nAntecedentes Normativos\nfootnotes here";
    expect(
      extractSubstantiveRange(withEarlyMention, { endMarker: "Antecedentes Normativos" }),
    ).toContain("real content");
    expect(
      extractSubstantiveRange(withEarlyMention, { endMarker: "Antecedentes Normativos" }),
    ).not.toContain("footnotes here");
  });

  it("uses the LAST occurrence of startMarker when startMarkerOccurrence is 'last'", () => {
    const withEarlyMention = "TOC: LIBRO PRIMERO mentioned here\nnoise\nLIBRO PRIMERO\nreal content";
    expect(
      extractSubstantiveRange(withEarlyMention, {
        startMarker: "LIBRO PRIMERO",
        startMarkerOccurrence: "last",
      }),
    ).toBe("LIBRO PRIMERO\nreal content");
  });

  it("throws BoundaryMarkerNotFoundError when startMarker isn't present", () => {
    expect(() => extractSubstantiveRange(doc, { startMarker: "NOPE" })).toThrow(
      BoundaryMarkerNotFoundError,
    );
  });

  it("throws BoundaryMarkerNotFoundError when endMarker isn't present", () => {
    expect(() => extractSubstantiveRange(doc, { endMarker: "NOPE" })).toThrow(
      BoundaryMarkerNotFoundError,
    );
  });

  it("throws when endMarker occurs before startMarker", () => {
    expect(() =>
      extractSubstantiveRange(doc, { startMarker: "ANEXO II", endMarker: "ANEXO I" }),
    ).toThrow(/occurs before start marker/);
  });
});
