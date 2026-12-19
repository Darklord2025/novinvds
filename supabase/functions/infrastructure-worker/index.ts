import { admin, check, json, provider } from "../_shared/panel.ts";
import { destructiveRecovery, infrastructureIdentity, ipReviewRequest } from "../_shared/infrastructure-review.ts";
import { infrastructureOutcome, infrastructureRevalidated } from "../_shared/infrastructure-outcome.ts";

async function authorized(req: Request) {
  const key = Deno.env.get("PANEL_INFRASTRUCTURE_WORKER_KEY");
  const supplied = req.headers.get("Authorization");
  if (!key || key.length < 32 || !supplied || supplied.length > 512) return false;
  const digest = async (value:string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
  const [actual,expected] = await Promise.all([digest(supplied),digest("Bearer "+key)]);
  return actual.reduce((diff,value,index) => diff|(value^expected[index]),0)===0;
}

Deno.serve(async (req:Request) => {
  if (req.method !== "POST") return json({error:"Method not allowed"},405);
  if (!await authorized(req)) return json({error:"Unauthorized"},401);
  if (Deno.env.get("PANEL_INFRASTRUCTURE_PROVIDER_ENABLED") !== "true")
    return json({state:"provider-disabled",processed:0});
  const db = admin();
  try {
    const {data:waiting} = check(await db.rpc("panel_ready_funded_infrastructure_v1",{p_limit:12}));
    const resumed = await Promise.allSettled((waiting ?? []).map(async ({id}:{id:string}) =>
      check(await db.rpc("panel_resume_funded_infrastructure_v1",{p_quote:id})).data));
    const {data:jobs} = check(await db.rpc("panel_claim_infrastructure_v1",{p_limit:4}));
    const results = await Promise.allSettled((jobs ?? []).map(async (job: {
      id:string; user_id:string; kind:string; data:Record<string,unknown>;
    }) => {
      const item = job.data;
      const finish = async (outcome:string, reference?:string, result?:string) =>
        check(await db.rpc("panel_finish_infrastructure_v1",{
          p_job:job.id,p_lease:item.lease,p_outcome:outcome,p_reference:reference ?? null,p_result:result ?? null,
        })).data;
      try {
        const sameOwnedNetwork = async (id:unknown, approved:unknown) => {
          const {data:row} = check(await db.from("panel_inventory").select("data,verified_at")
            .eq("id",id).eq("user_id",job.user_id).maybeSingle());
          if (!row?.verified_at || !Number.isFinite(Date.parse(row.verified_at))) return false;
          if((job.kind==="device-operation" || job.kind==="recovery-operation") && !["active","expiring"].includes(row.data?.status))return false;
          const identity = infrastructureIdentity(row.data);
          const prior = approved as Record<string,unknown>;
          return identity.providerId === prior.providerId && identity.providerServerId === prior.providerServerId &&
            identity.datacenterId === prior.datacenterId && identity.networkScopeId === prior.networkScopeId;
        };
        if (!(await sameOwnedNetwork(item.serviceId,item.sourceIdentity)) ||
            (item.targetId != null && !(await sameOwnedNetwork(item.targetId,item.targetIdentity)))) {
          await finish(item.attempts===1 ? "failed" : "review-required");
          return;
        }
        const ip = job.kind === "ip-operation";
        if (ip) {
          try {
            const source = infrastructureIdentity({providerOperationsV1:item.sourceIdentity});
            const target = item.targetIdentity == null ? undefined :
              infrastructureIdentity({providerOperationsV1:item.targetIdentity});
            ipReviewRequest(source,item.mode,target);
          } catch {
            await finish(item.attempts===1 ? "failed" : "review-required");
            return;
          }
        }
        if (item.attempts===1 && (typeof item.expiresAt!=="string" ||
            !Number.isFinite(Date.parse(item.expiresAt)) || Date.parse(item.expiresAt)<=Date.now())) {
          await finish("failed");
          return;
        }
        const configRequest=item.request as Record<string,unknown>|undefined;
        if(job.kind==="device-operation" && configRequest?.operation==="configure-vm" && configRequest.change==="ssh-key" && item.attempts===1){
          const target=item.configurationTarget as Record<string,unknown>|undefined;
          const {data:key}=check(await db.from("panel_ssh_keys").select("fingerprint")
            .eq("user_id",job.user_id).eq("id",configRequest.input).maybeSingle());
          if(!key || key.fingerprint!==target?.fingerprint){await finish("failed");return;}
        }
        const recovery=job.kind==="recovery-operation";
        if(recovery && destructiveRecovery(String(configRequest?.operation)) &&
          (item.recoveryContract!==1 || item.resumeAuthorizedAt || Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true")){
          await finish(item.attempts===1?"failed":"review-required");return;
        }
        if(job.kind==="device-operation" && (configRequest?.operation==="delete-drive" ||
          (configRequest?.operation==="configure-vm" && ["delete-vm","rebuild","app-remove"].includes(String(configRequest.change)))) &&
          Deno.env.get("PANEL_DESTRUCTIVE_DEVICE_ENABLED")!=="true"){
          await finish(item.attempts===1?"failed":"review-required");return;
        }
        const operation = {
          idempotencyKey:job.id,
          userId:job.user_id,
          quoteId:item.providerQuoteId,
          service:item.sourceIdentity,
          target:item.targetIdentity ?? null,
          mode:item.mode,
          selection:item.selection,
          request:item.request,
          agreedToman:item.heldToman,
          ...(job.kind==="device-operation" && item.blueprint ? {blueprint:item.blueprint} : {}),
        };
        if (!item.revalidatedAt && (item.resumeAuthorizedAt || job.kind==="device-operation" || recovery)) {
          // A legacy continuation with an earlier attempt may already be applied.
          if (job.kind!=="device-operation" && item.attempts!==1 && !item.revalidationRequired) {
            await finish("review-required");
            return;
          }
          const validation = await provider("infrastructure/revalidate-v1",{...operation,kind:job.kind}).catch(()=>null);
          if (!infrastructureRevalidated(validation,job)) {
            await finish("failed");
            return;
          }
          const {data:marked}=check(await db.rpc("panel_mark_infrastructure_revalidated_v1",{
            p_job:job.id,p_lease:item.lease,
          }));
          if (!marked) return;
        }
        const endpoint = ip ? "network/ip-apply-v1" : job.kind==="device-operation" ? "device/apply-v1" : "recovery/apply-v1";
        const reply:unknown = await provider(endpoint,operation);
        const outcome = infrastructureOutcome(reply,job);
        await finish(outcome.status,outcome.reference,outcome.result);
      } catch {
        await finish("provider-pending");
      }
    }));
    return json({processed:results.length,resumed:resumed.filter((result) => result.status==="fulfilled" && result.value==="pending").length,
      errors:[...results,...resumed].filter((result) => result.status==="rejected").length});
  } catch { return json({error:"Infrastructure worker unavailable"},503); }
});
