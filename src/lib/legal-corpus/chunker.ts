/**
 * InfoLEG's `texact.htm` pages mark each article as
 * `<span style="font-weight: bold;">ARTICULO N° &#8212;</span>` inline
 * within flowing text (confirmed against the real Código Civil y Comercial,
 * Código Penal, and Ley de Contrato de Trabajo pages — same pattern on all
 * three). No semantic wrapper elements, ISO-8859-1 encoded. This chunker
 * strips HTML to plain text first, then splits on the ARTICULO marker —
 * more robust than parsing while tags are still present, since the marker
 * survives tag-stripping regardless of what surrounds it.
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
    const sufijo = match[2] ? ` ${match[2]}` : "";
    const texto = plainText.slice(bodyStart, bodyEnd).trim();

    if (texto.length === 0) continue;

    chunks.push({
      articulo: `Art. ${numero}${sufijo}`,
      texto,
    });
  }

  return chunks;
}
