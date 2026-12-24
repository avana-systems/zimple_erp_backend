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

/** GST state / UT codes (first two digits of a GSTIN; place of supply). */
export const GST_STATE_NAMES: Readonly<Record<string, string>> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi',
  '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur',
  '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat', '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra',
  '29': 'Karnataka', '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory', '99': 'Centre Jurisdiction',
};

/** "Delhi - 07" for a place-of-supply code. */
export const placeOfSupplyLabel = (code: string | null | undefined): string | null => (code ? `${GST_STATE_NAMES[code] ?? 'State'} - ${code}` : null);
