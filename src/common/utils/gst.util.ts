const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** GSTIN check digit (15th character): Luhn mod-36 over the first 14 characters. */
export function gstinCheckDigit(gstin: string): string {
  let sum = 0;

  for (let i = 0; i < 14; i++) {
    const product = ALPHABET.indexOf(gstin.charAt(i)) * (i % 2 === 0 ? 1 : 2);

    sum += Math.floor(product / 36) + (product % 36);
  }

  return ALPHABET.charAt((36 - (sum % 36)) % 36);
}

/** Parses a GSTIN: format + check digit. Returns its state code and embedded PAN, or null if invalid. */
export function parseGstin(raw: string): { gstin: string; stateCode: string; pan: string } | null {
  const gstin = raw.trim().toUpperCase();

  if (!GSTIN_PATTERN.test(gstin) || gstinCheckDigit(gstin) !== gstin.charAt(14)) return null;

  return { gstin, stateCode: gstin.slice(0, 2), pan: gstin.slice(2, 12) };
}

/** UIN (UN bodies, embassies, notified institutions): state + year + 3-letter code + 5 digits + 3 characters. */
export const UIN_PATTERN = /^[0-9]{4}[A-Z]{3}[0-9]{5}[A-Z0-9]{3}$/;

/**
 * A GSTIN (checked fully) or a UIN (format only; UINs have no published check digit).
 * Returns the identifier, its kind and its state code, or null if neither.
 */
export function parseGstinOrUin(raw: string): { id: string; kind: 'gstin' | 'uin'; stateCode: string; pan: string | null } | null {
  const gstin = parseGstin(raw);

  if (gstin) return { id: gstin.gstin, kind: 'gstin', stateCode: gstin.stateCode, pan: gstin.pan };

  const uin = raw.trim().toUpperCase();

  return UIN_PATTERN.test(uin) ? { id: uin, kind: 'uin', stateCode: uin.slice(0, 2), pan: null } : null;
}
