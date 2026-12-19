export function panelUpdateLink(value: unknown): string | undefined {
  if (typeof value!=="string" || value.length>1000 || /[\\\s\x00-\x1f\x7f]/.test(value)) return undefined;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  try {
    const url=new URL(value);
    if (url.protocol==="https:" && url.hostname && !url.username && !url.password) return url.href;
  } catch { /* An invalid link is omitted. */ }
}
