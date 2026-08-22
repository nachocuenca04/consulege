import { describe, it, expect } from "vitest";
import { validateCitations } from "./citation-validator";
import type { RetrievedChunk } from "@/lib/legal-corpus/retrieval";

const retrieved: RetrievedChunk[] = [
  {
    codigo: "Código Civil y Comercial",
    articulo: "1710",
    texto: "Texto del art. 1710.",
    fuenteUrl: "https://example.org/ccyc/1710",
    similarity: 0.91,
  },
  {
    codigo: "Código Civil y Comercial",
    articulo: "1716",
    texto: "Texto del art. 1716.",
    fuenteUrl: "https://example.org/ccyc/1716",
    similarity: 0.87,
  },
];

describe("validateCitations", () => {
  it("keeps all declared citations when every one matches a retrieved chunk", () => {
    const { groundedCitations } = validateCitations(
      [
        { codigo: "Código Civil y Comercial", articulo: "1710" },
        { codigo: "Código Civil y Comercial", articulo: "1716" },
      ],
      retrieved,
    );
    expect(groundedCitations).toHaveLength(2);
    expect(groundedCitations).toEqual([
      { codigo: "Código Civil y Comercial", articulo: "1710", texto: "Texto del art. 1710." },
      { codigo: "Código Civil y Comercial", articulo: "1716", texto: "Texto del art. 1716." },
    ]);
  });

  it("drops all declared citations when none match a retrieved chunk", () => {
    const { groundedCitations } = validateCitations(
      [{ codigo: "Código de Minería", articulo: "79" }],
      retrieved,
    );
    expect(groundedCitations).toEqual([]);
  });

  it("keeps only the grounded subset on a mixed valid/invalid list", () => {
    const { groundedCitations } = validateCitations(
      [
        { codigo: "Código Civil y Comercial", articulo: "1710" },
        { codigo: "Ley de Contrato de Trabajo", articulo: "245" },
      ],
      retrieved,
    );
    expect(groundedCitations).toEqual([
      { codigo: "Código Civil y Comercial", articulo: "1710", texto: "Texto del art. 1710." },
    ]);
  });

  it("returns no grounded citations when the model declared none", () => {
    const { groundedCitations } = validateCitations([], retrieved);
    expect(groundedCitations).toEqual([]);
  });

  it("matches case-insensitively and ignores surrounding whitespace", () => {
    const { groundedCitations } = validateCitations(
      [{ codigo: "  código civil y comercial  ", articulo: "1710" }],
      retrieved,
    );
    expect(groundedCitations).toHaveLength(1);
  });

  it("deduplicates a citation declared more than once", () => {
    const { groundedCitations } = validateCitations(
      [
        { codigo: "Código Civil y Comercial", articulo: "1710" },
        { codigo: "Código Civil y Comercial", articulo: "1710" },
      ],
      retrieved,
    );
    expect(groundedCitations).toHaveLength(1);
  });
});
