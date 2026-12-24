/**
 * Formats a product display name with its brand (skipping "Unbranded" or duplicate prefix).
 */
export function formatProductTitle(
  name: string,
  brand?: string | null
): string {
  const cleanName = name.trim();
  const cleanBrand = (brand || "").trim();
  if (
    !cleanBrand ||
    cleanBrand.toLowerCase() === "unbranded" ||
    cleanName.toLowerCase().startsWith(cleanBrand.toLowerCase())
  ) {
    return cleanName;
  }
  return `${cleanBrand} — ${cleanName}`;
}
