import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptPii, decryptPii, PiiKeyConfigError, PiiDecryptionError } from "./pii";

describe("encryptPii / decryptPii", () => {
  const originalKey = process.env.PROFESIONAL_PII_KEY;

  beforeEach(() => {
    process.env.PROFESIONAL_PII_KEY = randomBytes(32).toString("base64");
  });

  afterEach(() => {
    process.env.PROFESIONAL_PII_KEY = originalKey;
  });

  it("round-trips a plaintext value correctly", () => {
    const plaintext = "20-12345678-9";
    const ciphertext = encryptPii(plaintext);
    expect(decryptPii(ciphertext)).toBe(plaintext);
  });

  it("produces different ciphertext for the same plaintext on repeated calls (random IV)", () => {
    const a = encryptPii("MAT-1234");
    const b = encryptPii("MAT-1234");
    expect(a).not.toBe(b);
  });

  it("does not store the plaintext anywhere in the ciphertext output", () => {
    const plaintext = "27-98765432-1";
    const ciphertext = encryptPii(plaintext);
    expect(ciphertext).not.toContain(plaintext);
  });

  it("throws PiiKeyConfigError when PROFESIONAL_PII_KEY is not set", () => {
    delete process.env.PROFESIONAL_PII_KEY;
    expect(() => encryptPii("20-12345678-9")).toThrow(PiiKeyConfigError);
  });

  it("throws PiiKeyConfigError when the key is the wrong length", () => {
    process.env.PROFESIONAL_PII_KEY = Buffer.from("too-short").toString("base64");
    expect(() => encryptPii("20-12345678-9")).toThrow(PiiKeyConfigError);
  });

  it("throws PiiDecryptionError on tampered ciphertext (auth tag mismatch)", () => {
    const ciphertext = encryptPii("20-12345678-9");
    const buf = Buffer.from(ciphertext, "base64");
    buf[buf.length - 1] ^= 0xff; // flip the last byte of the actual ciphertext
    const tampered = buf.toString("base64");
    expect(() => decryptPii(tampered)).toThrow(PiiDecryptionError);
  });

  it("throws PiiDecryptionError when decrypted under a different key than it was encrypted with", () => {
    const ciphertext = encryptPii("20-12345678-9");
    process.env.PROFESIONAL_PII_KEY = randomBytes(32).toString("base64"); // different key
    expect(() => decryptPii(ciphertext)).toThrow(PiiDecryptionError);
  });

  it("throws PiiDecryptionError on a ciphertext too short to be valid", () => {
    expect(() => decryptPii(Buffer.from("short").toString("base64"))).toThrow(PiiDecryptionError);
  });
});
