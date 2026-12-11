/** GS1 numeric barcodes, by digit count. */
const GS1_SYMBOLOGY: Record<number, string> = { 8: 'EAN-8', 12: 'UPC-A', 13: 'EAN-13', 14: 'GTIN-14' };

/** GS1 mod-10 check digit for the digits before it (weights 3,1,3,… from the right). */
export function gs1CheckDigit(body: string): number {
  let sum = 0;

  for (let i = 0; i < body.length; i++) {
    const digit = Number(body.charAt(body.length - 1 - i));

    sum += i % 2 === 0 ? digit * 3 : digit;
  }

  return (10 - (sum % 10)) % 10;
}

export interface BarcodeCheck {
  /** EAN-8 | UPC-A | EAN-13 | GTIN-14 | internal (any other code the scanner can read) */
  symbology: string;
  /** null for internal codes, which have no check digit. */
  check_digit_valid: boolean | null;
  /** EAN-13 starting with 2: an in-store (restricted circulation) number, not a manufacturer GTIN. */
  in_store: boolean;
}

/** Classifies a code: a GS1 length of digits must carry a valid check digit; anything else is an internal code. */
export function checkBarcode(code: string): BarcodeCheck {
  const symbology = /^\d+$/.test(code) ? GS1_SYMBOLOGY[code.length] : undefined;

  if (!symbology) return { symbology: 'internal', check_digit_valid: null, in_store: false };

  return {
    symbology,
    check_digit_valid: gs1CheckDigit(code.slice(0, -1)) === Number(code.slice(-1)),
    in_store: code.length === 13 && code.startsWith('2'),
  };
}

/** In-store EAN-13: "2" + 11-digit serial + check digit (GS1 restricted-circulation prefix 20-29). */
export function inStoreEan13(serial: number): string {
  const body = `2${String(serial).padStart(11, '0')}`;

  return body + gs1CheckDigit(body);
}
