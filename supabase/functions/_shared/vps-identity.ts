function field(value:unknown,maximum:number,message:string) {
  if (typeof value!=="string") throw Error(message);
  const cleaned=value.trim();
  if (cleaned.length>maximum || /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(cleaned))
    throw Error(message);
  return cleaned;
}

export function parseVpsIdentity(raw:unknown) {
  if (!raw || typeof raw!=="object" || Array.isArray(raw)) throw Error("Invalid server identity");
  const value=raw as Record<string,unknown>;
  const displayName=field(value.displayName,80,"Invalid display name");
  const hostname=field(value.hostname,253,"Invalid hostname").toLowerCase();
  if (!displayName || !hostname || !hostname.split(".").every((label) =>
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) throw Error("Invalid hostname or display name");
  const description=field(value.description ?? "",300,"Invalid description");
  const group=field(value.group ?? "",60,"Invalid group");
  if (!Array.isArray(value.tags) || value.tags.length>8) throw Error("Invalid server tags");
  const tags=Array.from(new Set(value.tags.map((tag)=>field(tag,32,"Invalid server tag")).filter(Boolean)));
  return {displayName,hostname,description,group,tags};
}
