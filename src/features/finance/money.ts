// Use integer millionths throughout. The schema rejects excess precision before conversion.
export function units(decimal: string) {
  const [whole, fraction = ""] = decimal.split(".");
  return BigInt(whole + fraction.padEnd(6, "0"));
}
