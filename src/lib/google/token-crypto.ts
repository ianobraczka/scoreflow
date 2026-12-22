import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ALGORITHM = "aes-256-gcm";
const PREFIX = "v1";

function getKey() {
  const raw = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  if (!raw) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY não configurada.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY precisa ter 32 bytes em base64.");
  }
  return key;
}

/** Criptografa com AES-256-GCM. Formato: `v1:<iv>:<tag>:<dados>` (base64). */
export function encryptToken(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64"), tag.toString("base64"), data.toString("base64")].join(":");
}

export function isEncryptedToken(value: string) {
  return value.startsWith(`${PREFIX}:`);
}

/**
 * Descriptografa um token salvo. Valores sem o prefixo `v1:` são tokens
 * antigos gravados em texto puro: são devolvidos como estão (e `legacy: true`)
 * para que o chamador os regrave criptografados.
 */
export function decryptToken(stored: string): { value: string; legacy: boolean } {
  if (!isEncryptedToken(stored)) return { value: stored, legacy: true };

  const [, iv, tag, data] = stored.split(":");
  if (!iv || !tag || !data) throw new Error("Token criptografado em formato inválido.");
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const plain = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]);
  return { value: plain.toString("utf8"), legacy: false };
}
