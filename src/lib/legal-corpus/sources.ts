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

const codigoPenalRange: ExtractRangeOptions = {
  startMarker: "LIBRO PRIMERO",
  startMarkerOccurrence: "last",
  endMarker: "Antecedentes Normativos",
};

const leyContratoTrabajoRange: ExtractRangeOptions = {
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
    codigo: "Código Penal de la Nación",
    ramaDerecho: "penal",
    url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/15000-19999/16546/texact.htm",
    parse: (rawHtml) =>
      chunkByArticle(extractSubstantiveRange(htmlToPlainText(rawHtml), codigoPenalRange)),
  },
  {
    codigo: "Ley de Contrato de Trabajo (20.744)",
    ramaDerecho: "laboral",
    url: "https://servicios.infoleg.gob.ar/infolegInternet/anexos/25000-29999/25552/texact.htm",
    // chunkByArticleParagraphs needs <p> boundaries intact, so it takes raw
    // HTML directly — unlike the other two, it must NOT go through
    // htmlToPlainText first (that would strip the very boundaries it needs).
    parse: (rawHtml) =>
      chunkByArticleParagraphs(extractSubstantiveRange(rawHtml, leyContratoTrabajoRange)),
  },
];
