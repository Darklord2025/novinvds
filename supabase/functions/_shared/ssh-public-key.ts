const kind = "ssh-ed25519";
const encoder = new TextEncoder();

export function sshBytes(...parts: Uint8Array[]) {
  const result = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let length = 0;
  for (const part of parts) {
    result.set(part, length);
    length += part.length;
  }
  return result;
}

export function sshField(value: string | Uint8Array) {
  const bytes = typeof value === "string" ? encoder.encode(value) : value;
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, bytes.length);
  return sshBytes(size, bytes);
}

export function decodeBase64(value: string) {
  return Uint8Array.from(atob(value), (byte) => byte.charCodeAt(0));
}

export function encodeBase64(value: Uint8Array) {
  return btoa(String.fromCharCode(...value));
}

export function sshEd25519Public(raw: Uint8Array) {
  if (raw.length !== 32) throw Error("Invalid Ed25519 key length");
  return sshBytes(sshField(kind), sshField(raw));
}

export async function parsePanelPublicKey(value: unknown) {
  if (typeof value !== "string" || value.length > 400 || /[\r\n]/.test(value))
    throw Error("Enter a single Ed25519 public key");
  const match = /^ssh-ed25519[ \t]+([A-Za-z0-9+/]+={0,2})(?:[ \t]+.*)?$/.exec(value.trim());
  if (!match) throw Error("Enter a single Ed25519 public key");
  const wire = decodeBase64(match[1]);
  if (wire.length !== 51) throw Error("Invalid Ed25519 public key");
  const canonical = sshEd25519Public(wire.slice(-32));
  const rawKey = wire.slice(-32);
  if (!canonical.every((byte, i) => byte === wire[i]) || rawKey.every((byte) => byte === 0))
    throw Error("Invalid Ed25519 public key");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", canonical));
  return {
    publicKey: kind + " " + encodeBase64(canonical),
    fingerprint: "SHA256:" + encodeBase64(digest).replace(/=+$/, ""),
  };
}
