// Shared by the form, sign-in return path, and order API. No server credentials.
// A leading # identifies an order name; bare long digits preserve old ID links.
export function normalizeTrackingReference(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  const input = value.trim();
  if (/^(?:id|ref)[:\s#]+/i.test(input)) {
    const legacyId = input.replace(/^(?:id|ref)[:\s#]+/i, "").replace(/ /g, "");
    return /^[1-9]\d{9,19}$/.test(legacyId) ? legacyId : null;
  }
  const reference = input.replace(/^order(?:\s+(?:number|no\.?))?[:\s]+/i, "").trim();
  const numeric = reference.replace(/ /g, "");
  if (/^#?[1-9]\d{0,19}$/.test(numeric)) {
    if (numeric.startsWith("#")) return numeric;
    return numeric.length < 10 ? `#${numeric}` : numeric;
  }
  // Preserve safe store prefixes/suffixes, such as NM-9999 or _Store1001.
  if (/^#?[A-Za-z0-9_-]{1,64}$/.test(reference) && /\d/.test(reference) && /[A-Za-z_-]/.test(reference)) {
    return reference;
  }
  return null;
}
