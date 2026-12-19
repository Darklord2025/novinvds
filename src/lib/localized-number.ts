export function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/٬/g, ",")
    .replace(/٫/g, ".");
}
export function localizedDigits(value: string | number, fa: boolean) {
  const latin = normalizeDigits(String(value));
  return fa ? latin.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : latin;
}
// A displayed Persian reference must also be searchable when pasted back into the panel.
export function searchText(value: string) {
  return normalizeDigits(value).trim().toLowerCase();
}
