/** "123.45" (rupees, up to 2 decimals) → 12345 paise; null when it isn't a valid amount. No floating point. */
export function rupeesToPaise(input: string): number | null {
  const value = input.trim().replace(/,/g, "");
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** 12345 paise → "123.45" for an editable rupee field. */
export function paiseToRupeesInput(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const rest = paise % 100;
  return rest ? `${whole}.${String(rest).padStart(2, "0")}` : String(whole);
}

/** Basis points → "8%" / "7.5%" (display only). */
export function formatBp(bp: number): string {
  const whole = Math.trunc(bp / 100);
  const rest = bp % 100;
  return rest ? `${whole}.${String(rest).padStart(2, "0").replace(/0$/, "")}%` : `${whole}%`;
}

/** "7.5" (percent, up to 2 decimals) → 750 basis points; null when invalid. */
export function percentToBp(input: string): number | null {
  const match = /^(\d{1,2})(?:\.(\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
