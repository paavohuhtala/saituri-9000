export function centsToEurPrice(cents: number): string {
  const price = (cents / 100).toFixed(2).replace(".", ",").replace("-", "− ");

  return `${price} €`;
}

export function centsToFloatEur(cents: number | null | undefined): number | null {
  if (cents === undefined || cents === null) {
    return null;
  }

  return cents / 100;
}

export function floatEurToInputValue(value: number | null | undefined): string {
  if (value === undefined || value === null) {
    return "";
  }

  return value.toFixed(2).replace(".", ",");
}

/**
 * Parses a non-negative decimal number typed by the user, accepting both a comma and a dot as the decimal separator.
 * Returns null if the text isn't such a number.
 */
export function parseDecimalInput(value: string): number | null {
  const trimmed = value.trim();

  // Number.parseFloat alone would accept trailing garbage, such as "1,5x"
  if (!/^\d*([,.]\d*)?$/.test(trimmed)) {
    return null;
  }

  const number = Number.parseFloat(trimmed.replace(",", "."));
  return Number.isNaN(number) ? null : number;
}
