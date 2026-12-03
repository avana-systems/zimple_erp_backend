/**
 * Normalises an Indian-first phone number to E.164.
 * "98450 12345" / "098450-12345" / "+91 98450 12345" → "+919845012345". Returns null if invalid.
 */
export function toE164(input: string, defaultCountryCode = '91'): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('+')) {
    return /^\d{8,15}$/.test(digits) ? `+${digits}` : null;
  }

  const local = digits.replace(/^0+/, '');

  if (local.length === 10) return `+${defaultCountryCode}${local}`;
  if (local.length === 12 && local.startsWith(defaultCountryCode)) return `+${local}`;

  return null;
}

export const isEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
