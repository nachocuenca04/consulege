/**
 * InfoLEG's texact.htm pages are Windows-1252 encoded, not strict
 * ISO-8859-1/Latin-1 — confirmed against the real Ley de Contrato de
 * Trabajo document, which mixes literal CP1252 bytes (e.g. 0x97 for
 * em-dash) with the `&#8212;` HTML entity for the same character
 * inconsistently. Decoding as Latin-1 leaves CP1252-specific bytes in the
 * 0x80-0x9F range as invalid C1 control characters instead of the
 * printable characters they represent (smart quotes, em/en-dash, etc.),
 * which can silently break downstream parsing (a stray control character
 * sitting where whitespace was expected).
 *
 * Node's built-in `TextDecoder` accepts the "windows-1252" label without
 * erroring, but doesn't apply the real CP1252 mapping in this environment
 * (verified: identical output to Latin-1 for known-divergent bytes) — so
 * decoding correctly needs this explicit table rather than relying on it.
 *
 * Every other byte (0x00-0x7F ASCII, 0xA0-0xFF Latin-1 supplement) is
 * identical between CP1252 and Latin-1, which Node's `latin1` buffer
 * encoding already decodes correctly — only this table needs to be applied
 * as a post-process patch over that.
 */
const CP1252_HIGH_RANGE: Record<number, string> = {
  0x80: "€", // €
  0x82: "‚", // ‚
  0x83: "ƒ", // ƒ
  0x84: "„", // „
  0x85: "…", // …
  0x86: "†", // †
  0x87: "‡", // ‡
  0x88: "ˆ", // ˆ
  0x89: "‰", // ‰
  0x8A: "Š", // Š
  0x8B: "‹", // ‹
  0x8C: "Œ", // Œ
  0x8E: "Ž", // Ž
  0x91: "‘", // '
  0x92: "’", // '
  0x93: "“", // "
  0x94: "”", // "
  0x95: "•", // •
  0x96: "–", // –
  0x97: "—", // —
  0x98: "˜", // ˜
  0x99: "™", // ™
  0x9A: "š", // š
  0x9B: "›", // ›
  0x9C: "œ", // œ
  0x9E: "ž", // ž
  0x9F: "Ÿ", // Ÿ
  // 0x81, 0x8D, 0x8F, 0x90, 0x9D are unassigned in CP1252 — left as their
  // Latin-1 C1-control equivalent, same as real-world lenient decoders do.
};

/** Decodes raw bytes from an InfoLEG texact.htm response as Windows-1252. */
export function decodeInfolegHtml(bytes: Uint8Array | Buffer): string {
  const latin1 = Buffer.from(bytes).toString("latin1");
  let result = "";
  for (let i = 0; i < latin1.length; i++) {
    const code = latin1.charCodeAt(i);
    result += code in CP1252_HIGH_RANGE ? CP1252_HIGH_RANGE[code] : latin1[i];
  }
  return result;
}
