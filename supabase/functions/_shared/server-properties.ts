export const panelServerKinds = ["vps", "dedicated", "cloud", "hourly", "multilocation"];
export const maxServerTags = 8;
export function validServerTag(tag:unknown):tag is string {
  return typeof tag==="string" && !!tag.trim() && tag.length<=32 && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(tag);
}
export function tagSuggestions(tags:string[],selected:string[],query:string) {
  const search=query.trim().toLowerCase();
  return [...new Set(tags.filter(validServerTag).map(tag=>tag.trim()))]
    .filter(tag=>!selected.includes(tag) && tag.toLowerCase().includes(search)).slice(0,12);
}

export const serviceColors=["blue","green","violet","amber","rose"];
export function serviceLabel(value:unknown):{alias?:string;color?:string;favorite?:boolean;pinned?:boolean;project?:string;tags?:string[]}{
  const {alias="",color="",favorite=false,pinned=false,project='',tags=[]}=(value??{}) as Record<string,unknown>;
  if(typeof pinned!=="boolean" || (project!=="" && !validServerTag(project)) || typeof alias!=="string" || (alias!=="" && !validServerTag(alias)) ||
      typeof favorite!=="boolean" || typeof color!=="string" || (color && !serviceColors.includes(color)))throw Error("Invalid server properties");
  return {...(pinned?{pinned}:{}),...(project?{project:project.trim()}:{}),
    ...(Array.isArray(tags) && tags.length && tags.length<=maxServerTags && tags.every(validServerTag)?{tags:tags.map(t=>t.trim())}:{}),
    ...(alias?{alias:alias.trim()}:{}),...(color?{color}:{}),...(favorite?{favorite}:{})};
}

export function serverProperties(value: unknown) {
  if (!value || typeof value !== "object") throw Error("Invalid server properties");
  const {description, tags} = value as Record<string, unknown>;
  if (typeof description !== "string" || description.length > 1000 ||
      !Array.isArray(tags) || tags.length > maxServerTags || tags.some(tag => !validServerTag(tag))) {
    throw Error("Invalid server properties");
  }
  return {...serviceLabel(value),description:description.trim(), tags:[...new Set((tags as string[]).map(tag=>tag.trim()))]};
}

export const blankServerProperties:ReturnType<typeof serverProperties> = {description:"", tags:[] as string[]};
