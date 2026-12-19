import {readDeviceDetails,deviceRequest,readDeviceQuote} from "../../supabase/functions/_shared/device-operations";
import {availableChange} from "../../supabase/functions/_shared/device-changes";
import type {infrastructureIdentity} from "../../supabase/functions/_shared/infrastructure-review";

type Identity=ReturnType<typeof infrastructureIdentity>;
const label=(fa:string,en:string)=>({fa,en});
export function previewDeviceDetails(source:Identity) {
  const change=(change:string,id:string,name:ReturnType<typeof label>,effect:ReturnType<typeof label>,extra={})=>({
    change,revision:"sample-revision",requiresStopped:true,options:[{id,label:name,effect,...extra}]
  });
  const drive={id:"test-boot",name:"Sample system disk",datacenterId:source.datacenterId,providerId:source.providerId,
    attachedTo:source.providerServerId,bytes:20*2**30,type:"SSD",bootOrder:1,operations:[]};
  return readDeviceDetails({...source,verified:true,observedAt:new Date().toISOString(),state:"stopped",drives:[drive],operations:[],
    compute:{hypervisor:"KVM"},changes:[
      change("cpu-profile","sample-profile",label("پروفایل نمونهٔ KVM","Sample KVM profile"),label("پروفایل پردازنده پس از راه‌اندازی مؤثر می‌شود.","CPU profile takes effect at boot."),
        {cpu:{model:"Sample CPU",hypervisor:"KVM",sockets:1,coresPerSocket:2,threadsPerCore:1,numa:false}}),
      change("metadata","user.environment",label("محیط","Environment"),label("فرادادهٔ کاربر","User metadata")),
      change("boot-order","disk-first",label("دیسک سیستم","System disk first"),label("دیسک نمونه در اولین جایگاه است.","The sample disk boots first."),
        {bootOrder:["test-boot"],firstDiskBootable:true}),
      change("clone","dc-sample",label("همین دیتاسنتر","Same datacenter"),label("ساخت کپی مستقل از ماشین نمونه.","Create an independent copy of the sample server.")),
    ]},source);
}
export function previewDeviceQuote(source:Identity,input:unknown){
  const device=previewDeviceDetails(source),request=deviceRequest(input);
  if(request.operation!=="configure-vm")throw Error("Unavailable in device preview");
  availableChange(request,device);
  const option=device.changes.find(row=>row.change===request.change)!.options.find(row=>row.id===request.option)!;
  const quote=readDeviceQuote({...source,verified:true,request,id:"sample-review",eligible:true,capacityVerified:true,
    expiresAt:new Date(Date.now()+60000).toISOString(),priceToman:0,
    impact:{compatible:true,dependenciesVerified:true,effect:option.effect,retained:["test-boot"],removed:[]}},source,request);
  return {...quote,quoteId:"sample-review",preview:true};
}
