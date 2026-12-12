export function canonicalDomain(value: string) {
  const raw = value.trim();
  if (/[\s/:@?#\\%]/.test(raw)) throw Error("Invalid domain");
  const host = new URL("https://" + raw).hostname.toLowerCase();
  if (
    host.length > 253 ||
    !host.split(".").every((part) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) ||
    !/\.(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(host)
  ) throw Error("Invalid domain");
  return host;
}
