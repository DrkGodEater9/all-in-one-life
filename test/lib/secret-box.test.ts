// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { decryptSecret, encryptSecret, matchesHash, sha256 } from "@/lib/secret-box";

describe("secret-box", () => {
  beforeEach(() => {
    process.env.SECRET_BOX_KEY = crypto.randomBytes(32).toString("base64");
  });
  afterEach(() => {
    delete process.env.SECRET_BOX_KEY;
  });

  it("cifra y descifra; cada cifrado es distinto", () => {
    const a = encryptSecret("123456:secreto");
    const b = encryptSecret("123456:secreto");
    expect(a).not.toBe(b);
    expect(a).not.toContain("secreto");
    expect(decryptSecret(a)).toBe("123456:secreto");
  });

  it("rechaza un valor alterado", () => {
    const parts = encryptSecret("hola").split(".");
    parts[3] = Buffer.from("otra cosa").toString("base64url");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });

  it("deriva la clave de SUPABASE_SERVICE_ROLE_KEY si no hay SECRET_BOX_KEY", () => {
    delete process.env.SECRET_BOX_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
    expect(decryptSecret(encryptSecret("x"))).toBe("x");
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it("compara contra un hash en tiempo constante", () => {
    expect(matchesHash("abc", sha256("abc"))).toBe(true);
    expect(matchesHash("abd", sha256("abc"))).toBe(false);
    expect(matchesHash(null, sha256("abc"))).toBe(false);
  });
});
