const ticketId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Only identifiers belong in a link. The existing account snapshot/API resolves ownership.
export function readTicketRoute(query: URLSearchParams, preview=false) {
  const tab = query.get("tab");
  const creating = tab === "tickets" && query.get("newTicket") === "1";
  const ticket = query.get("ticket") || "";
  const invoice = query.get("invoice") || "";
  return {
    creating,
    ticket: (creating || tab === "ticket-details") && (ticketId.test(ticket) || (preview && /^(1001|1002)$/.test(ticket))) ? ticket : null,
    invoice: creating && !ticket && invoice.length <= 253 && invoice ? invoice : null,
  };
}

export function writeTicketRoute(query: URLSearchParams, creating: boolean, ticket: string | null, invoice: string | null, preview=false) {
  const tab = query.get("tab");
  const openForm = tab === "tickets" && creating;
  for (const key of ["newTicket", "ticket", "invoice"]) query.delete(key);
  if (!openForm) query.delete("department");
  if (!openForm || ticket || invoice || query.get("department")!=="billing") query.delete("bankDemo");
  if (!openForm || ticket || invoice || query.get("department")!=="security") query.delete("issue");
  if (!openForm || ticket || invoice || query.get("department")!=="technical") query.delete("operationId");
  if (!openForm || ticket || query.get("department")!=="billing") query.delete("debt");
  if (openForm) query.set("newTicket", "1");
  if ((openForm || tab === "ticket-details") && ticket && (ticketId.test(ticket) || (preview && /^(1001|1002)$/.test(ticket)))) query.set("ticket", ticket);
  if (openForm && !ticket && invoice) query.set("invoice", invoice);
}
