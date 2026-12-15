// Shape and arithmetic checks only. The provider still supplies payable prices.
export function validCartLines(input: unknown, display = false): boolean {
  if (!Array.isArray(input) || !input.length || input.length > 100) return false;
  const ids = new Set<string>();
  const hostnames = new Set<string>();
  let total = 0, units = 0;
  for (const row of input) {
    if (!row || typeof row.id !== "string" || !row.id || row.id.trim() !== row.id ||
        row.id.length > 300 || ids.has(row.id) ||
        !["vps", "hosting", "dedicated", "domain", "addon"].includes(row.type) ||
        !Number.isSafeInteger(row.quantity) || row.quantity <= 0 ||
        row.quantity > 100000000000 ||
        (row.meta !== undefined && (!row.meta || typeof row.meta !== "object" || Array.isArray(row.meta)))) return false;
    ids.add(row.id);
    units += row.quantity;
    if (row.meta?.serverIdentity !== undefined) {
      const hostname = row.meta.serverIdentity?.hostname;
      if (row.type !== "vps" || row.quantity !== 1 || typeof hostname !== "string" ||
          !hostname.trim() || hostnames.has(hostname.toLowerCase())) return false;
      hostnames.add(hostname.toLowerCase());
    }
    if (display) {
      if (typeof row.name !== "string" || !row.name.trim() || typeof row.period !== "string" ||
          !Number.isSafeInteger(row.price) || row.price < 0 ||
          (row.specs != null && (!Array.isArray(row.specs) || row.specs.some((v:unknown)=>typeof v!=="string"))))
        return false;
      total += row.price * row.quantity;
    }
  }
  return Number.isSafeInteger(units) && Number.isSafeInteger(total) && total <= 100000000000;
}
