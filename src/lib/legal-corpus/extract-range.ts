/**
 * Slices out the substantive body of an InfoLEG document, dropping
 * boilerplate that would otherwise pollute the chunker: enacting-law
 * preambles/signatures before the real text starts, and trailing
 * "Antecedentes Normativos" (amendment history) / errata appendices after
 * it ends — both of which contain "Artículo N" phrasing that collides with
 * the real article-marker pattern (confirmed against the real Código Civil
 * y Comercial: without this cut, the last real article's chunk absorbed the
 * entire trailing amendment-history section since nothing bounded it).
 *
 * Markers are looked up with `lastIndexOf`/`indexOf` on the *last*
 * occurrence of `endMarker` and, when `startMarker` is given, the text
 * starting there — since these documents also reference "Antecedentes
 * Normativos" etc. once early as a nav link before the real occurrence.
 */
export type ExtractRangeOptions = {
  /** Substring where the substantive body begins (inclusive). Omit to start from the top. */
  startMarker?: string;
  /**
   * Which occurrence of startMarker to use. Defaults to "first". Several
   * InfoLEG documents mention the real start-of-body marker once early in a
   * table-of-contents/nav block before its real occurrence (confirmed in
   * both the Civil Code and Código Penal) — pass "last" for those.
   */
  startMarkerOccurrence?: "first" | "last";
  /** Substring where the substantive body ends (exclusive) — matched at its LAST occurrence. */
  endMarker?: string;
};

export class BoundaryMarkerNotFoundError extends Error {
  constructor(marker: string, kind: "start" | "end") {
    super(`${kind} marker not found in document: ${JSON.stringify(marker)}`);
    this.name = "BoundaryMarkerNotFoundError";
  }
}

export function extractSubstantiveRange(
  text: string,
  { startMarker, startMarkerOccurrence = "first", endMarker }: ExtractRangeOptions,
): string {
  let start = 0;
  if (startMarker) {
    const idx =
      startMarkerOccurrence === "last" ? text.lastIndexOf(startMarker) : text.indexOf(startMarker);
    if (idx === -1) throw new BoundaryMarkerNotFoundError(startMarker, "start");
    start = idx;
  }

  let end = text.length;
  if (endMarker) {
    const idx = text.lastIndexOf(endMarker);
    if (idx === -1) throw new BoundaryMarkerNotFoundError(endMarker, "end");
    if (idx <= start) {
      throw new Error(
        `end marker ${JSON.stringify(endMarker)} occurs before start marker in the document`,
      );
    }
    end = idx;
  }

  return text.slice(start, end);
}
