export const euro = (cents: number, locale: string) =>
  new Intl.NumberFormat(locale === "ro" ? "ro-RO" : "en-IE", { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
