export const ticketFileLimits = { count: 5, each: 3 * 1024 * 1024, total: 8 * 1024 * 1024 };
export const ticketFileTypes: Record<string,string> = {
  jpg:"image/jpeg", jpeg:"image/jpeg", png:"image/png", webp:"image/webp",
  pdf:"application/pdf", txt:"text/plain", log:"text/plain",
};
export const ticketFileAccept = Object.keys(ticketFileTypes).map(ext => "." + ext).join(",");
export const ticketBucket = "panel-ticket-attachments";
export interface TicketFile { id:string; name:string; size:number; type:string }
export interface StoredTicketFile extends TicketFile { path:string }
type Candidate = Pick<File,"name" | "size" | "type">;

export function ticketFileProblem(files: readonly Candidate[]) {
  if (files.length > ticketFileLimits.count) return "count";
  let total = 0;
  for (const file of files) {
    const ext = file.name.split(".").at(-1)?.toLowerCase();
    const expected = ext && Object.prototype.hasOwnProperty.call(ticketFileTypes, ext) ? ticketFileTypes[ext] : "";
    if (!file.name.includes(".") || !expected || file.name.length > 180 ||
        /[\\/\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(file.name) ||
        (file.type && file.type !== "application/octet-stream" && file.type !== expected)) return "type";
    if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > ticketFileLimits.each) return "size";
    total += file.size;
  }
  if (total > ticketFileLimits.total) return "total";
  return null;
}

export function validatedTicketMime(file: Candidate, bytes: Uint8Array) {
  if (ticketFileProblem([file]) || bytes.length !== file.size) throw Error("Invalid ticket file");
  const extension = file.name.split(".").at(-1)!.toLowerCase();
  const type = ticketFileTypes[extension];
  const match = (at: number, signature: number[]) => signature.every((n,i) => bytes[at+i] === n);
  const ascii = (from: number, to: number) => new TextDecoder("latin1").decode(bytes.subarray(from,to));
  let safe = false;
  switch (type) {
    case "image/png":
      safe = bytes.length >= 45 && match(0,[137,80,78,71,13,10,26,10]) &&
        ascii(12,16) === "IHDR" && ascii(bytes.length-8,bytes.length-4) === "IEND";
      break;
    case "image/jpeg":
      safe = bytes.length >= 12 && match(0,[255,216,255]) && match(bytes.length-2,[255,217]);
      break;
    case "image/webp":
      safe = bytes.length >= 20 && ascii(0,4) === "RIFF" && ascii(8,12) === "WEBP" &&
        ["VP8 ","VP8L","VP8X"].includes(ascii(12,16)) &&
        new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(4,true) + 8 === bytes.length;
      break;
    case "application/pdf": {
      if (ascii(0,5) !== "%PDF-" || !/%%EOF\s*$/.test(ascii(Math.max(0,bytes.length-2048),bytes.length))) break;
      // Deny active content, embedded payloads and containers that hide named objects.
      const names = ascii(0,bytes.length).replace(/#([0-9a-f]{2})/gi,(_,hex) => String.fromCharCode(Number.parseInt(hex,16)));
      safe = !/\/(?:JavaScript|JS|Launch|EmbeddedFile|EmbeddedFiles|OpenAction|AA|RichMedia|XFA|Encrypt|ObjStm|SubmitForm|ImportData)(?=[\s/<>{}\[\]()%]|$)/i.test(names);
      break;
    }
    case "text/plain": {
      try {
        const text = new TextDecoder("utf-8",{fatal:true}).decode(bytes);
        safe = !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text) &&
          !/^\s*(?:#!|<!doctype\s+html|<html\b|<script\b|<svg\b|<\?xml|<\?php)/i.test(text);
      } catch { /* Invalid UTF-8. */ }
      break;
    }
  }
  if (!safe) throw Error("File bytes do not match an allowed safe format");
  return type;
}

export function canViewPanelTicket(userId: string, appMetadata: unknown, ticket: { user_id: string; department: string }) {
  return ticket.user_id === userId || ticketStaffAccess(appMetadata,ticket.department);
}

export function ticketStaffAccess(appMetadata: unknown, department: string) {
  if (!appMetadata || typeof appMetadata !== "object") return false;
  const scopes = (appMetadata as { panel_staff_departments?: unknown }).panel_staff_departments;
  return Array.isArray(scopes) && (scopes.includes(department) ||
    (department.startsWith("technical-") && scopes.includes("technical")));
}
