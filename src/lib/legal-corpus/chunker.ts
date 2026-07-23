/**
 * InfoLEG's `texact.htm` pages are ISO-8859-1 encoded, plain HTML with no
 * semantic wrapper elements around articles — but the actual marker
 * convention varies by document (confirmed against the real Código Civil y
 * Comercial, Código Penal, and Ley de Contrato de Trabajo pages):
 *
 * - Código Civil y Comercial / Código Penal: marker + dash + body all
 *   inline in one flowing paragraph, e.g. `ARTICULO 1°.- Cuerpo...`.
 *   Handled by `chunkByArticle` below, which flattens to plain text first
 *   (safe here since the marker survives tag-stripping) then splits on the
 *   dash-separated pattern.
 * - Ley de Contrato de Trabajo: no dash at all — each article is its own
 *   `<p>` starting with the marker and title, with the body in *separate*
 *   subsequent paragraphs. Handled by `chunkByArticleParagraphs` further
 *   below, which needs `<p>` boundaries intact and so operates on raw HTML,
 *   not flattened text.
 */

const HTML_ENTITIES: Record<string, string> = {
  "&#8212;": "—",
  "&#8211;": "–",
  "&nbsp;": " ",
  "&aacute;": "á",
  "&eacute;": "é",
  "&iacute;": "í",
  "&oacute;": "ó",
  "&uacute;": "ú",
  "&Aacute;": "Á",
  "&Eacute;": "É",
  "&Iacute;": "Í",
  "&Oacute;": "Ó",
  "&Uacute;": "Ú",
  "&ntilde;": "ñ",
  "&Ntilde;": "Ñ",
  "&deg;": "°",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&sect;": "§",
};

export function htmlToPlainText(html: string): string {
  let text = html
    // Line-breaking tags become newlines before stripping, so paragraph
    // structure survives as whitespace instead of collapsing into one line.
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  for (const [entity, char] of Object.entries(HTML_ENTITIES)) {
    text = text.replaceAll(entity, char);
  }
  // Catch-all for numeric entities not in the explicit map above.
  text = text.replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));

  return text;
}

export type ArticleChunk = {
  articulo: string;
  texto: string;
};

// Matches "ARTICULO 1°", "ARTICULO 12 bis", "Artículo 45 ter", etc.
// InfoLEG uses several separator styles before the article body — confirmed
// against the real texact.htm pages, including two publisher typos found in
// the live Código Civil y Comercial text (Art. 762 and 1536 use a comma
// instead of a period): bare em-dash ("1° —"), period-hyphen ("1°.-"), and
// comma-hyphen ("762,-"). "°" (degree sign, U+00B0) and "º" (masculine
// ordinal indicator, U+00BA) are both accepted — visually near-identical but
// distinct characters, and Código Penal uses "º" where the Civil Code uses
// "°"; missing this silently dropped Art. 1-9 entirely (the whole regex
// failed to match, not just the ordinal) until caught by validating against
// the real document. A dash character is always required — deliberately
// NOT matching on a bare trailing period, since "conforme al artículo 5."
// (an ordinary sentence-final citation, not a new article) would otherwise
// false-positive and incorrectly split real article text. This means a rare
// publisher inconsistency with no dash at all (e.g. "ARTICULO 1272." — found
// once in ~2700 real articles) is a known, deliberate gap; catch it via
// post-ingestion article-count QA, not a riskier regex.
const ARTICLE_MARKER =
  /art[ií]culo\s+(\d+)\s*[°º]?\s*(bis|ter|quater|quinquies|sexies)?\s*[.,]?\s*[—–-]+\s*/gi;

/**
 * Splits plain text (already run through htmlToPlainText) into per-article
 * chunks. Text before the first article marker (preamble, enacting
 * formula) and structural headers between articles (TITULO/CAPITULO/LIBRO)
 * are dropped — callers that need those for context should extract them
 * separately before calling this.
 */
export function chunkByArticle(plainText: string): ArticleChunk[] {
  const matches = [...plainText.matchAll(ARTICLE_MARKER)];
  const chunks: ArticleChunk[] = [];

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    const next = matches[i + 1];
    const bodyStart = match.index! + match[0].length;
    const bodyEnd = next ? next.index! : plainText.length;

    const numero = match[1];
    // Normalized to lowercase for consistency across the corpus — sources
    // are inconsistent about casing (Ley de Contrato de Trabajo has both
    // "bis" and "TER" for the same kind of suffix).
    const sufijo = match[2] ? ` ${match[2].toLowerCase()}` : "";
    const texto = plainText.slice(bodyStart, bodyEnd).trim();

    if (texto.length === 0) continue;

    chunks.push({
      articulo: `Art. ${numero}${sufijo}`,
      texto,
    });
  }

  return chunks;
}

// Ley de Contrato de Trabajo uses a THIRD, unrelated convention (confirmed
// against the real texact.htm page): no dash separator at all. Each article
// is its own <p> starting with "Artículo N°" or the abbreviated "Art. N.",
// immediately followed by the article's title within that same paragraph,
// with the body text starting in the NEXT paragraph(s) — e.g.
// `<p>Art. 14.  Nulidad por fraude laboral.</p>` then a separate `<p>` with
// the actual body. A plain "no separator required" regex on flattened text
// would be too risky here — ordinary prose like "conforme al artículo 5
// anterior" would false-positive as a new article. Anchoring on paragraph
// boundaries instead (a marker only counts if it's the first thing in a
// `<p>`) avoids that: real body text never opens a paragraph by literally
// starting with "Artículo N".
const PARAGRAPH_BLOCK = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
// Punctuation after the suffix group ("bis"/"ter"/...) varies across real
// examples in this document: a period ("92 bis."), a colon ("255 bis:"), or
// nothing at all when the whole title lives in the next paragraph ("132
// BIS." with the paragraph ending right there). `[.:]?` plus `\s*` (not
// `\s{1,}`) covers all three — same backtracking trap as before applies if
// this is too strict: the suffix group is optional, so any punctuation/
// whitespace combination the regex can't satisfy right after it causes the
// engine to backtrack past the suffix entirely rather than fail the match,
// silently dropping "bis"/"ter" instead of raising an error. Caught via
// duplicate-label validation against the real document.
// [\s\S] instead of `.` + the `s` (dotAll) flag: the project targets ES2017,
// and the `s` flag needs ES2018+. [\s\S] matches any character including
// newlines without needing it.
const PARAGRAPH_INITIAL_MARKER =
  /^\s*art(?:[ií]culo|\.)\s+(\d+)\s*[°º]?\.?\s*(bis|ter|quater|quinquies|sexies)?[.:]?\s*([\s\S]*)$/i;

/**
 * Splits raw HTML (not pre-flattened — needs <p> boundaries intact) into
 * per-article chunks for documents using the paragraph-per-marker
 * convention (Ley de Contrato de Trabajo). Each matching paragraph's
 * trailing text becomes the article's title/opening line; subsequent
 * non-matching paragraphs accumulate as the body until the next marker
 * paragraph.
 */
export function chunkByArticleParagraphs(html: string): ArticleChunk[] {
  const paragraphs = [...html.matchAll(PARAGRAPH_BLOCK)].map((m) => htmlToPlainText(m[1]).trim());

  type Pending = { articulo: string; parts: string[] };
  const chunks: ArticleChunk[] = [];
  let pending: Pending | null = null;

  const flush = () => {
    if (!pending) return;
    const texto = pending.parts.join("\n\n").trim();
    if (texto.length > 0) {
      chunks.push({ articulo: pending.articulo, texto });
    }
    pending = null;
  };

  for (const paragraph of paragraphs) {
    const match = paragraph.match(PARAGRAPH_INITIAL_MARKER);
    if (match) {
      flush();
      const [, numero, sufijoRaw, rest] = match;
      const sufijo = sufijoRaw ? ` ${sufijoRaw.toLowerCase()}` : "";
      pending = { articulo: `Art. ${numero}${sufijo}`, parts: rest.trim() ? [rest.trim()] : [] };
    } else if (pending && paragraph.length > 0) {
      pending.parts.push(paragraph);
    }
  }
  flush();

  return chunks;
}
