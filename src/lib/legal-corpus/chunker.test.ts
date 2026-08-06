import { describe, it, expect } from "vitest";
import { htmlToPlainText, chunkByArticle, chunkByArticleParagraphs } from "./chunker";

describe("htmlToPlainText", () => {
  it("strips tags and decodes the em-dash entity InfoLEG uses before article bodies", () => {
    const html =
      '<span style="font-weight: bold;">ARTICULO 1&deg; &#8212;</span> Texto del articulo.<br>';
    expect(htmlToPlainText(html)).toContain("ARTICULO 1° — Texto del articulo.");
  });

  it("decodes accented characters", () => {
    expect(htmlToPlainText("Art&iacute;culo con acentuaci&oacute;n y &ntilde;")).toBe(
      "Artículo con acentuación y ñ",
    );
  });

  it("converts <br> and block-closing tags to newlines", () => {
    const html = "Primera linea.<br>Segunda linea.</p>Tercera.";
    const text = htmlToPlainText(html);
    expect(text).toBe("Primera linea.\nSegunda linea.\nTercera.");
  });
});

describe("chunkByArticle", () => {
  // Modeled directly on the real Código Civil y Comercial texact.htm markup
  // (fetched and inspected during the issue #3 spike), after htmlToPlainText.
  const sample = `
El Senado y Camara de Diputados de la Nacion Argentina reunidos en Congreso sancionan con fuerza de Ley:

ARTICULO 1° — Fuentes y aplicación. Los casos que este Código rige deben ser
resueltos según las leyes que resulten aplicables.

ARTICULO 2° — Interpretación. La ley debe ser interpretada teniendo en cuenta
sus palabras, sus finalidades y las leyes análogas.

ARTICULO 3° — Deber de resolver. El juez debe resolver los asuntos que sean
sometidos a su jurisdicción.
`;

  it("extracts every article as a separate chunk", () => {
    const chunks = chunkByArticle(sample);
    expect(chunks).toHaveLength(3);
    expect(chunks.map((c) => c.articulo)).toEqual(["Art. 1", "Art. 2", "Art. 3"]);
  });

  it("captures the correct body text for each article, excluding the marker and the next one", () => {
    const chunks = chunkByArticle(sample);
    expect(chunks[0].texto).toBe(
      "Fuentes y aplicación. Los casos que este Código rige deben ser\nresueltos según las leyes que resulten aplicables.",
    );
    expect(chunks[0].texto).not.toContain("ARTICULO 2");
  });

  it("drops preamble text before the first article marker", () => {
    const chunks = chunkByArticle(sample);
    expect(chunks.every((c) => !c.texto.includes("Congreso sancionan"))).toBe(true);
  });

  it("handles 'bis'/'ter' suffixed articles", () => {
    const text = "ARTICULO 12 bis — Cuerpo del articulo bis.\nARTICULO 13 — Siguiente articulo.";
    const chunks = chunkByArticle(text);
    expect(chunks[0].articulo).toBe("Art. 12 bis");
    expect(chunks[0].texto).toBe("Cuerpo del articulo bis.");
  });

  it("handles the period-hyphen separator InfoLEG uses in the actual code body (vs the bare em-dash in enacting-law preambles)", () => {
    // Modeled on the real Anexo I markup: "ARTICULO 1°.- Fuentes y aplicación..."
    const text =
      "ARTICULO 1°.- Fuentes y aplicación. Los casos que este Código rige.\nARTICULO 2°.- Interpretación. La ley debe ser interpretada.";
    const chunks = chunkByArticle(text);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].articulo).toBe("Art. 1");
    expect(chunks[0].texto).toBe("Fuentes y aplicación. Los casos que este Código rige.");
  });

  it("handles the comma-hyphen typo variant found in the real source (Art. 762, 1536)", () => {
    const text = "ARTICULO 762,- Individualización. Cuerpo del articulo.\nARTICULO 763 — Siguiente.";
    const chunks = chunkByArticle(text);
    expect(chunks[0].articulo).toBe("Art. 762");
    expect(chunks[0].texto).toBe("Individualización. Cuerpo del articulo.");
  });

  it("does NOT match a bare trailing period as a marker (avoids false-splitting an ordinary sentence-final citation)", () => {
    const text = "El primer articulo remite a lo dispuesto en el artículo 5. Además corresponde señalar otras cuestiones conexas.";
    expect(chunkByArticle(text)).toEqual([]);
  });

  it("handles the masculine ordinal indicator 'º' (U+00BA), distinct from the degree sign '°' (U+00B0) used elsewhere (Código Penal uses 'º')", () => {
    const text = "ARTICULO 1º.- Cuerpo con ordinal masculino.\nARTICULO 2º.- Siguiente.";
    const chunks = chunkByArticle(text);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].articulo).toBe("Art. 1");
    expect(chunks[0].texto).toBe("Cuerpo con ordinal masculino.");
  });

  it("is case-insensitive and tolerates the accented 'Artículo' variant", () => {
    const text = "Artículo 5° — Cuerpo con articulo acentuado.";
    const chunks = chunkByArticle(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].articulo).toBe("Art. 5");
  });

  it("returns an empty array for text with no article markers", () => {
    expect(chunkByArticle("Texto sin ningun articulo aca.")).toEqual([]);
  });

  it("skips a marker with no body text before the next one", () => {
    const text = "ARTICULO 1° —\nARTICULO 2° — Cuerpo real.";
    const chunks = chunkByArticle(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].articulo).toBe("Art. 2");
  });
});

describe("chunkByArticleParagraphs", () => {
  // Modeled directly on the real Ley de Contrato de Trabajo texact.htm
  // markup (fetched and inspected during the issue #3 spike): marker +
  // title in one <p>, body in the next.
  const sample = `
<p align="justify">Artículo 1&deg;  Fuentes de regulación.</p>
</b>
<p align="justify">El contrato de trabajo y la relación de trabajo se
rige:</p>
<p align="justify">a) Por esta ley.</p>
<b>
<p align="justify">Art. 2&deg;  Ambito de aplicación.</p>
<p align="justify">La vigencia de esta ley queda condicionada a que la
aplicación de sus disposiciones resulte compatible.<br>
</p>
`;

  it("extracts each article's title (same paragraph as the marker) plus body (subsequent paragraphs)", () => {
    const chunks = chunkByArticleParagraphs(sample);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].articulo).toBe("Art. 1");
    expect(chunks[0].texto).toBe(
      "Fuentes de regulación.\n\nEl contrato de trabajo y la relación de trabajo se\nrige:\n\na) Por esta ley.",
    );
  });

  it("handles the abbreviated 'Art.' form as well as the full 'Artículo'", () => {
    const chunks = chunkByArticleParagraphs(sample);
    expect(chunks[1].articulo).toBe("Art. 2");
    expect(chunks[1].texto).toContain("Ambito de aplicación.");
    expect(chunks[1].texto).toContain("vigencia de esta ley");
  });

  it("does not false-positive on body text that merely mentions another article mid-paragraph", () => {
    const text = `
<p align="justify">Art. 5&deg;  Primer articulo.</p>
<p align="justify">Este texto menciona el artículo 3 en medio de la oración, lo cual no debe generar un nuevo articulo.</p>
<p align="justify">Art. 6&deg;  Segundo articulo.</p>
<p align="justify">Cuerpo del segundo.</p>
`;
    const chunks = chunkByArticleParagraphs(text);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].texto).toContain("no debe generar un nuevo articulo");
  });

  it("returns an empty array when no paragraph starts with an article marker", () => {
    expect(chunkByArticleParagraphs("<p>Solo texto normal, sin articulos.</p>")).toEqual([]);
  });

  it("captures the bis/ter suffix even when a period directly follows it (real source: 'Art. 92 bis.', 'Art. 92 TER.')", () => {
    const text = `
<p align="justify"><b>Art. 92 bis.</b>  <span style="font-weight: bold;">Período de prueba.</span></p>
<p align="justify">Cuerpo del articulo bis.</p>
<p align="justify">Art. 92 TER. Contrato de Trabajo a tiempo parcial.</p>
<p align="justify">Cuerpo del articulo ter.</p>
`;
    const chunks = chunkByArticleParagraphs(text);
    expect(chunks).toHaveLength(2);
    expect(chunks[0].articulo).toBe("Art. 92 bis");
    expect(chunks[0].texto.startsWith("Período de prueba.")).toBe(true);
    expect(chunks[1].articulo).toBe("Art. 92 ter");
  });

  it("handles a marker paragraph with no trailing title text at all (whole title is in the next paragraph)", () => {
    const text = `
<p align="justify"><b>Art. 132 BIS.</b></p>
<p align="justify">Cuerpo completo del articulo en el parrafo siguiente.</p>
`;
    const chunks = chunkByArticleParagraphs(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].articulo).toBe("Art. 132 bis");
    expect(chunks[0].texto).toBe("Cuerpo completo del articulo en el parrafo siguiente.");
  });

  it("handles a colon after the suffix instead of a period ('Art. 255 bis:')", () => {
    const text = `<p align="justify"><b>Art. 255 bis: Plazo de Pago.</b></p>`;
    const chunks = chunkByArticleParagraphs(text);
    expect(chunks[0].articulo).toBe("Art. 255 bis");
    expect(chunks[0].texto).toBe("Plazo de Pago.");
  });
});
