import { describe, expect, it } from "vitest";
import { DUMMY_HASH, hashPassword, verifyPassword } from "./password";

describe("password", () => {
  it("verifica la contraseña correcta y rechaza otras", async () => {
    const hash = await hashPassword("empanadas-de-carne");
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await verifyPassword("empanadas-de-carne", hash)).toBe(true);
    expect(await verifyPassword("empanadas-de-pollo", hash)).toBe(false);
  });

  it("usa sal distinta en cada hash", async () => {
    expect(await hashPassword("misma-clave-123")).not.toBe(await hashPassword("misma-clave-123"));
  });

  it("el hash de relleno nunca valida y los formatos raros no rompen", async () => {
    expect(await verifyPassword("cualquiera", DUMMY_HASH)).toBe(false);
    expect(await verifyPassword("x", "md5$abc")).toBe(false);
  });
});
