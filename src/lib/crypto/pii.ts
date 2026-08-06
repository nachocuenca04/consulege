import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";

/**
 * Application-layer encryption for profesionales.dni_cuit and .matricula
 * (issue #5) — these are sensitive personal identifiers and must not sit in
 * plaintext, even though the database itself is encrypted at rest.
 *
 * AES-256-GCM: authenticated encryption, so a corrupted/tampered ciphertext
 * fails loudly (auth tag mismatch) instead of silently decrypting to
 * garbage. IV and auth tag are packed alongside the ciphertext in one
 * base64 string, so the DB only needs a single text column, not three.
 */
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // NIST-recommended for GCM
const AUTH_TAG_LENGTH = 16;
const KEY_LENGTH = 32; // AES-256

export class PiiKeyConfigError extends Error {}
export class PiiDecryptionError extends Error {}

function getKey(): Buffer {
  const keyBase64 = process.env.PROFESIONAL_PII_KEY;
  if (!keyBase64) {
    throw new PiiKeyConfigError(
      "PROFESIONAL_PII_KEY is not set. Generate one with: openssl rand -base64 32",
    );
  }
  const key = Buffer.from(keyBase64, "base64");
  if (key.length !== KEY_LENGTH) {
    throw new PiiKeyConfigError(
      `PROFESIONAL_PII_KEY must decode to ${KEY_LENGTH} bytes (got ${key.length}). Generate one with: openssl rand -base64 32`,
    );
  }
  return key;
}

/** Encrypts a plaintext value (DNI/CUIT, matrícula) into a storable ciphertext string. */
export function encryptPii(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, encrypted]).toString("base64");
}

/** Decrypts a ciphertext string produced by encryptPii. Throws PiiDecryptionError if tampered/corrupted. */
export function decryptPii(ciphertext: string): string {
  const key = getKey();
  const buf = Buffer.from(ciphertext, "base64");

  if (buf.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new PiiDecryptionError("Ciphertext is too short to contain a valid IV and auth tag.");
  }

  const iv = buf.subarray(0, IV_LENGTH);
  const authTag = buf.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const encrypted = buf.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  try {
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8");
  } catch {
    throw new PiiDecryptionError(
      "Failed to decrypt — ciphertext may be corrupted, tampered with, or encrypted under a different key.",
    );
  }
}
