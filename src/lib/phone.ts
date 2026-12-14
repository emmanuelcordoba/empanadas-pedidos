/**
 * Normaliza celulares argentinos al formato internacional que usa WhatsApp (549 + área + número).
 * Acepta: "381 5551234", "0381-15-555-1234", "+54 9 381 555 1234", "3815551234".
 * Devuelve null si no se puede interpretar con seguridad.
 */
export function normalizeArPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");

  if (digits.startsWith("549")) digits = digits.slice(3);
  else if (digits.startsWith("54")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);

  // Formato local con "15": área (2 a 4 dígitos) + 15 + número. Total 12 dígitos.
  if (digits.length === 12) {
    for (const areaLen of [2, 3, 4]) {
      if (digits.slice(areaLen, areaLen + 2) === "15") {
        digits = digits.slice(0, areaLen) + digits.slice(areaLen + 2);
        break;
      }
    }
  }

  return digits.length === 10 ? `549${digits}` : null;
}

/** Formato de lectura: +54 9 381 555-1234 (asume área de 3 dígitos, solo cosmético). */
export function formatPhone(normalized: string): string {
  const local = normalized.replace(/^549/, "");
  return `+54 9 ${local.slice(0, 3)} ${local.slice(3, 6)}-${local.slice(6)}`;
}

export function waLink(phone: string, text?: string): string {
  const base = `https://wa.me/${phone.replace(/\D/g, "")}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}
