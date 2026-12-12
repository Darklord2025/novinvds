import { decodeBase64, encodeBase64, sshBytes, sshEd25519Public, sshField } from "../../supabase/functions/_shared/ssh-public-key";

export async function generateSshKey() {
  const keys = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", keys.privateKey);
  if (!jwk.d) throw Error("Private seed unavailable");
  const seed = decodeBase64(jwk.d.replace(/-/g, "+").replace(/_/g, "/"));
  if (seed.length !== 32) throw Error("Invalid private seed");
  const publicWire = sshEd25519Public(raw);
  const check = crypto.getRandomValues(new Uint8Array(4));
  const fields = sshBytes(
    check, check, sshField("ssh-ed25519"), sshField(raw), sshField(sshBytes(seed, raw)), sshField(""),
  );
  const padding = Uint8Array.from({length: 8 - fields.length % 8}, (_, index) => index + 1);
  const privateWire = sshBytes(
    new TextEncoder().encode("openssh-key-v1\0"),
    sshField("none"), sshField("none"), sshField(""),
    new Uint8Array([0,0,0,1]), sshField(publicWire), sshField(sshBytes(fields, padding)),
  );
  const pem = encodeBase64(privateWire).match(/.{1,70}/g)?.join("\n");
  return {
    publicKey: "ssh-ed25519 " + encodeBase64(publicWire),
    privateKey: "-----BEGIN OPENSSH PRIVATE KEY-----\n" + pem + "\n-----END OPENSSH PRIVATE KEY-----\n",
  };
}
