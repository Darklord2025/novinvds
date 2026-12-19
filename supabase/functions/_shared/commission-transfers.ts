import { check, type admin } from "./panel.ts";
import { commissionTransferPageSize, type CommissionReceipt, type CommissionTransferDetail } from "./commission-contract.ts";

type Db = ReturnType<typeof admin>;
interface ReceiptRow {
  id: string;
  tracking_number: string;
  gross_toman: number;
  fee_toman: number;
  net_toman: number;
  requested_at: string;
  completed_at: string;
}
const columns = "id,tracking_number,gross_toman,fee_toman,net_toman,requested_at,completed_at";
const unavailable = "انتقال در دسترس نیست / Transfer unavailable";
export const duplicateTransferTicket = "برای این انتقال تیکت باز وجود دارد / An open ticket already exists for this transfer";

function project(row: ReceiptRow): CommissionReceipt {
  return {
    id: row.id, trackingNumber: row.tracking_number, at: row.completed_at,
    grossToman: row.gross_toman, feeToman: row.fee_toman, netToman: row.net_toman,
    source: "commission", destination: "credit", status: "completed",
    history: [{ at: row.requested_at, status: "requested" }, { at: row.completed_at, status: "completed" }],
  };
}

export function commissionUuid(value: unknown) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value))
    throw Error(unavailable);
  return value.toLowerCase();
}

export async function commissionReceipt(db: Db, owner: string, id: unknown) {
  const {data} = check(await db.from("panel_commission_transfers").select(columns)
    .eq("user_id",owner).eq("id",commissionUuid(id)).maybeSingle());
  if (!data) throw Error(unavailable);
  return project(data);
}

export async function commissionTransferDetail(db: Db, owner: string, id: unknown): Promise<CommissionTransferDetail> {
  const receipt = await commissionReceipt(db,owner,id);
  const related = () => db.from("panel_tickets").select("id,number,status").eq("user_id",owner)
    .eq("commission_transfer_id",receipt.id).order("number",{ascending:false});
  const [tickets, open] = await Promise.all([
    related().limit(commissionTransferPageSize),
    related().in("status",["open","answered"]).limit(1),
  ]);
  const openTicket = check(open).data?.[0] ?? null;
  return {receipt,tickets:check(tickets).data ?? [],openTicket};
}

export async function commissionTransferSearch(db: Db, owner: string, query: unknown, page: unknown) {
  const raw = typeof query === "string" ? query.trim().toUpperCase()
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) - (digit <= "٩" ? 0x660 : 0x6f0))) : "";
  if (!/^[A-Z0-9-]{0,35}$/.test(raw)) return {transfers:[],hasMore:false};
  if (typeof page !== "number" || !Number.isSafeInteger(page) || page < 0 || page > 100_000)
    throw Error("Invalid transfer page");
  const offset = page * commissionTransferPageSize;
  let selection = db.from("panel_commission_transfers").select(columns).eq("user_id",owner);
  if (raw) selection = selection.like("tracking_number","%"+raw+"%");
  const {data} = check(await selection.order("completed_at",{ascending:false}).order("id",{ascending:false})
    .range(offset,offset+commissionTransferPageSize));
  const rows = data ?? [];
  return {transfers:rows.slice(0,commissionTransferPageSize).map(project),hasMore:rows.length>commissionTransferPageSize};
}
