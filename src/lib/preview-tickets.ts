import type { PanelTicket } from "./panel-model";

// Submitted preview conversations live only in this tab. Never store drafts or files.
const key = "novinvds.review.tickets.v1";

function isTicket(t: PanelTicket) {
  return t && typeof t.id === "string" && Number.isSafeInteger(t.number) &&
    typeof t.subject === "string" && typeof t.department === "string" &&
    typeof t.createdAt === "string" && ["open","answered","closed"].includes(t.status) &&
    Array.isArray(t.messages) && t.messages.every(m => m && typeof m.body === "string" &&
      typeof m.at === "string" && (m.sender === "customer" || m.sender === "support"));
}

export function restorePreviewTickets(seed: PanelTicket[]) {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) || "[]");
    if (!Array.isArray(saved)) return seed;
    const tickets: PanelTicket[] = saved.filter(isTicket);
    return [...tickets, ...seed.filter(t => !tickets.some(row => row.id === t.id))];
  } catch {
    return seed;
  }
}

export function savePreviewTicket(ticket: PanelTicket) {
  const others = restorePreviewTickets([]).filter(t => t.id !== ticket.id);
  const saved = [ticket, ...others].sort((a,b) => b.number - a.number);
  try {
    sessionStorage.setItem(key, JSON.stringify(saved, (field,value) =>
      field === "attachments" ? undefined : value));
  } catch {
    throw Error("ذخیره تیکت در این نشست ممکن نیست / Cannot save the ticket in this preview session");
  }
}
