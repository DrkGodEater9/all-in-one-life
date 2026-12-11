import crypto from "node:crypto";

/**
 * Cifrado simétrico para secretos que la app necesita volver a leer (p. ej.
 * el token del bot de Telegram de cada usuario). AES-256-GCM: confidencial y
 * autenticado, así que un valor alterado en la base no se descifra.
 *
 * Clave: `SECRET_BOX_KEY` (32 bytes en base64). Si no está, se deriva con
 * HKDF de `SUPABASE_SERVICE_ROLE_KEY`, que ya es un secreto del servidor; en
 * ese caso, rotar esa clave obliga a volver a conectar los bots.
 *
 * Formato: "v1.<iv>.<tag>.<cifrado>" en base64url.
 */

const VERSION = "v1";

function key(): Buffer {
  const explicit = process.env.SECRET_BOX_KEY;
  if (explicit) {
    const k = Buffer.from(explicit, "base64");
    if (k.length !== 32) throw new Error("SECRET_BOX_KEY debe ser de 32 bytes en base64");
    return k;
  }
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error("Falta SECRET_BOX_KEY o SUPABASE_SERVICE_ROLE_KEY para cifrar secretos");
  return Buffer.from(crypto.hkdfSync("sha256", base, "personal-os", "secret-box:v1", 32));
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, data].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(".");
}

export function decryptSecret(box: string): string {
  const [version, iv, tag, data] = box.split(".");
  if (version !== VERSION || !iv || !tag || !data) throw new Error("Secreto con formato desconocido");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

/** Compara `value` con un hash SHA-256 guardado, en tiempo constante. */
export function matchesHash(value: string | null | undefined, hash: string | null | undefined): boolean {
  if (!value || !hash) return false;
  const a = Buffer.from(sha256(value), "hex");
  const b = Buffer.from(hash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
