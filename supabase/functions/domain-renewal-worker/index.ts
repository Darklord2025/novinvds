import { admin, check, json, provider, sendMail } from "../_shared/panel.ts";

async function authorized(req: Request) {
  const secret = Deno.env.get("PANEL_DOMAIN_WORKER_KEY");
  if (!secret || secret.length < 32) return false;
  const value = req.headers.get("Authorization");
  if (!value || value.length > 512) return false;
  const hash = async (text:string) => new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text)));
  const [given,expected] = await Promise.all([hash(value),hash("Bearer "+secret)]);
  return given.reduce((diff,byte,i)=>diff|(byte^expected[i]),0)===0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({error:"Method not allowed"},405);
  if (!await authorized(req)) return json({error:"Unauthorized"},401);
  const db=admin();
  const enabled = Deno.env.get("PANEL_DOMAIN_PROVIDER_ENABLED")==="true";
  if (!enabled) return json({state:"provider-disabled",processed:0});
  const fulfill = Deno.env.get("PANEL_DOMAIN_REAL_RENEWAL")==="true";
  const days = Number(Deno.env.get("PANEL_DOMAIN_RENEWAL_WINDOW_DAYS") || 14);
  try {
    const {data: jobs}=check(await db.rpc("panel_claim_domain_renewals",{p_days:days,p_limit:4,p_fulfill:fulfill}));
    const results=await Promise.allSettled((jobs || []).map(async (job:any) => {
      const finish=async (step:string,data:unknown)=>check(await db.rpc("panel_finish_domain_renewal",
        {p_id:job.id,p_lease:job.lease,p_step:step,p_data:data})).data;
      try {
        const scope={userId:job.user_id,serviceId:job.domain_id,domain:job.domain_name,
          expectedExpiry:job.expiry,idempotencyKey:job.id};
        if (job.phase==="quote") {
          const quote=await provider("renewal-quote",{...scope,unit:"months",count:12,months:12});
          if (quote.renewable!==true || typeof quote.reference!=="string" ||
            !(Date.parse(quote.expiresAt)>Date.now()) || !Number.isSafeInteger(quote.subtotalToman) || quote.subtotalToman<=0) {
            await finish("failure",{code:"quote-unavailable"});
            return;
          }
          const id=await finish("quote",{eligible:true,reference:quote.reference,expiresAt:quote.expiresAt,
            subtotalToman:quote.subtotalToman});
          if (id && Deno.env.get("RESEND_API_KEY") && Deno.env.get("PANEL_MAIL_FROM")) {
            try {
              const {data: preference}=check(await db.from("panel_preferences").select("data").eq("user_id",job.user_id).maybeSingle());
              if (preference?.data?.email===false || preference?.data?.renewal===false) return;
              const {data:{user}}=check(await db.auth.admin.getUserById(job.user_id));
              if (user?.email && user.email_confirmed_at)
                await sendMail(user.email,"پیش‌فاکتور تمدید دامنه | Domain renewal proforma",
                  "پیش‌فاکتور در بخش فاکتورهای NovinVDS آماده است. پرداختی انجام نشده است.\nA renewal proforma is available in NovinVDS. No payment has been made.");
            } catch {
              await db.from("panel_requests").insert({user_id:job.user_id,kind:"domain-renewal-email",status:"failed",data:{domainId:job.domain_id,invoiceId:id}});
            }
          }
        } else if (fulfill && job.payment_reference && job.invoice_id && job.quote_reference) {
          const result=await provider("domain-renew",{...scope,invoiceId:job.invoice_id,
            paymentReference:job.payment_reference,quoteReference:job.quote_reference});
          if (result.status==="pending") await finish("retry",{code:"provider-pending"});
          else if (result.status==="renewed" && result.domainId===job.domain_id)
            await finish("renewed",{status:"renewed",expiry:result.expiry,reference:result.reference});
          else await finish("failure",{code:"invalid-confirmation"});
        }
      } catch {
        await finish("retry",{code:job.phase==="quote"?"quote-unavailable":"registrar-unavailable"});
      }
    }));
    return json({state:"processed",count:results.length,errors:results.filter(x=>x.status==="rejected").length});
  } catch { return json({error:"Domain renewal worker unavailable"},503); }
});
