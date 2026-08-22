import type { RamaDerecho } from "@/db/schema";
import { chunkByArticle, chunkByArticleParagraphs, htmlToPlainText, type ArticleChunk } from "./chunker";
import { extractSubstantiveRange, type ExtractRangeOptions } from "./extract-range";

export type LegalSource = {
  /** Value stored in legal_corpus_chunks.codigo. */
  codigo: string;
  ramaDerecho: RamaDerecho;
  url: string;
  /**
   * Each InfoLEG document uses its own article-marker convention —
   * confirmed against the three real sources during the issue #3 spike, not
   * assumed. See chunker.ts for what each parser handles.
   */
  parse: (rawHtml: string) => ArticleChunk[];
};

const civilYComercialRange: ExtractRangeOptions = {
  startMarker: "ANEXO I",
  endMarker: "ANEXO II",
};

const leyContratoTrabajoRange: ExtractRangeOptions = {
  endMarker: "Antecedentes Normativos",
};

const leyDefensaConsumidorRange: ExtractRangeOptions = {
  endMarker: "Antecedentes Normativos",
};

export const LEGAL_SOURCES: LegalSource[] = [
  {
    codigo: "Código Civil y Comercial de la Nación",
    ramaDerecho: "civil_comercial",
    url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/235000-239999/235975/texact.htm",
    parse: (rawHtml) =>
      chunkByArticle(extractSubstantiveRange(htmlToPlainText(rawHtml), civilYComercialRange)),
  },
  {
    codigo: "Ley de Contrato de Trabajo (20.744)",
    ramaDerecho: "laboral",
    url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/25000-29999/25552/texact.htm",
    // chunkByArticleParagraphs needs <p> boundaries intact, so it takes raw
    // HTML directly — unlike the others, it must NOT go through
    // htmlToPlainText first (that would strip the very boundaries it needs).
    parse: (rawHtml) =>
      chunkByArticleParagraphs(extractSubstantiveRange(rawHtml, leyContratoTrabajoRange)),
  },
  {
    codigo: "Ley de Defensa del Consumidor (24.240)",
    ramaDerecho: "derecho_consumidor",
    url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/0-4999/638/texact.htm",
    // Same dash-separated-inline convention as the Civil Code (confirmed
    // against the real document during the branch-swap spike) — despite one
    // benign quirk in the source itself: a later amendment (Ley 26.361)
    // duplicated article number 66, which InfoLEG's own annotation on the
    // page acknowledges. chunkByArticle resolves it the same defensible way
    // it already handles the Civil Code's known publisher typos: caught via
    // post-ingestion article-count QA, not a riskier parsing workaround.
    parse: (rawHtml) =>
      chunkByArticle(extractSubstantiveRange(htmlToPlainText(rawHtml), leyDefensaConsumidorRange)),
  },
];
