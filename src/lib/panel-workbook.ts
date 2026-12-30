import { strToU8, zipSync } from "fflate";

type Cell = string | number | Date;
export type Report = { kind?:"transactions"|"usage"|"invoices"|"tickets"; title:string; fa:boolean; headers:string[]; rows:Cell[][]; filters:string[]; amount?:number; status?:number };
const xml=(s:string)=>Array.from(s).filter(c=>c.charCodeAt(0)>=32||"\t\n\r".includes(c)).join("").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const col=(i:number)=>String.fromCharCode(65+i);
export function reportDay(value:string){
  if(!/^\d{4}-\d\d-\d\d(?:T|$)/.test(value)||!Number.isFinite(Date.parse(value)))return value;
  const day=value.length===10?value:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(new Date(value));
  return Object.assign(new Date(value.length===10?day+"T00:00:00Z":value),{source:value});
}
export function workbook({fa,headers,rows,amount,status,filters,title,kind}:Report){
  const t=(a:string,b:string)=>fa?a:b;
  const summary:Cell[][]=[[title,"NOVIN VDS"],[t("زمان خروجی","Generated"),new Date().toLocaleString(fa?"fa-IR":"en-GB",{timeZone:"UTC",timeZoneName:"short"})],
    [t("فیلترها و بازه","Filters and range"),filters.filter(Boolean).map(f=>fa&&f==="all"?"همه":f).join(" · ")||t("همه","All")],[t("تعداد","Count"),rows.length]];
  if(amount!=null){
    const values=rows.map(r=>r[amount]).filter((v):v is number=>typeof v==="number"&&Number.isFinite(v));
    summary.push([t("واحد","Currency"),t("تومان","Toman")],[kind==="invoices"?t("جمع اسمی با لغوشده","Nominal total including cancelled"):kind==="transactions"?t("خالص","Net"):t("جمع","Total"),values.reduce((a,b)=>a+b,0)]);
    if(values.some(v=>v<0))summary.push([t("ورودی","Credits"),values.reduce((a,b)=>a+Math.max(0,b),0)],[t("خروجی","Debits"),values.reduce((a,b)=>a-Math.min(0,b),0)]);
  }
  if(status!=null&&kind!=="tickets"){
    const counts=new Map<string,number>();
    for(const row of rows){const key=String(row[status]);counts.set(key,(counts.get(key)||0)+1)}
    summary.push(...counts.entries());
  }
  const plots:{name:string;start:number;end:number;line:boolean}[]=[];
  function plot(name:string,values:Map<string,number>,line=false){
    if(!values.size)return;
    summary.push([name,kind==="tickets"?t("تعداد","Count"):t("تومان","Toman")]);
    const start=summary.length+1;
    summary.push(...values.entries());
    plots.push({name,start,end:summary.length,line});
  }
  if(kind==="tickets"&&rows.length){
    for(const column of [3,2]){
      const group=new Map<string,number>();
      for(const row of rows){
        const label=String(row[column]??"").trim();
        if(label)group.set(label,(group.get(label)??0)+1);
      }
      plot(headers[column],group);
    }
  }
  if(kind&&rows.length&&amount!=null){
    const grouped=new Map<string,number>();
    if(kind==="invoices")for(const key of (fa?["پرداخت شده","پرداخت نشده","معوقه","لغو شده"]:["Paid","Unpaid","Overdue","Cancelled"]))grouped.set(key,0);
    for(const row of rows){
      const value=row[amount];
      if(typeof value!=="number")continue;
      const key=kind==="transactions"?t(value<0?"خروجی":"ورودی",value<0?"Debits":"Credits"):String(row[kind==="usage"?1:4]);
      grouped.set(key,(grouped.get(key)||0)+(kind==="transactions"?Math.abs(value):value));
    }
    if(kind==="invoices")summary.push([t("بدهی پرداخت‌نشده و معوق","Outstanding including overdue"),(grouped.get(t("پرداخت نشده","Unpaid"))||0)+(grouped.get(t("معوقه","Overdue"))||0)]);
    plot(kind==="usage"?t("مصرف بر اساس سرویس","Usage by service"):kind==="transactions"?t("جریان وجه","Cash flow"):t("مبلغ بر اساس وضعیت","Amount by status"),grouped);
    if(kind==="transactions"){
      const days=new Map<string,number>();
      for(const row of rows)if(row[1] instanceof Date){
        const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tehran"}).format(row[1]);
        days.set(date,(days.get(date)||0)+Number(row[amount]));
      }
      if(days.size>1)plot(t("خالص روزانه","Daily net"),new Map([...days].sort()),true);
    }
  }
  const files:Record<string,Uint8Array>={};
  const put=(name:string,text:string)=>{files[name]=strToU8(text)};
  const sheet=(data:Cell[][])=>{
    const widths=data[0].map((_,i)=>Math.min(60,data.reduce((w,r)=>Math.max(w,String(r[i]).length+5),18)));
    const body=data.map((row,y)=>'<row r="'+(y+1)+'">'+row.map((v,x)=>{
      const date=v instanceof Date;
      const number=typeof v==="number"&&Number.isFinite(v);
      const style=y===0?1:2+(y%2)*3+(date?2:number?1:0);
      const tag='<c r="'+col(x)+(y+1)+'" s="'+style+'"';
      return date||number?tag+'><v>'+(date?v.getTime()/86400000+25569:v)+'</v></c>':
        tag+' t="inlineStr"><is><t xml:space="preserve">'+xml(String(v??""))+'</t></is></c>';
    }).join("")+'</row>').join("");
    return '<worksheet xmlns="'+ns+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="'+Number(fa)+'"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData>'+body+'</sheetData>'+(data===summary?'':'<autoFilter ref="A1:'+col(widths.length-1)+data.length+'"/>')+'<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  };
  put("xl/worksheets/sheet1.xml",sheet(summary));
  const dates=headers.flatMap((_,i)=>rows.some(row=>row[i] instanceof Date)?[i]:[]);
  const extra=dates.flatMap(i=>[headers[i]+" (ISO)",...(fa?[headers[i]+" (شمسی)"]:[])]);
  const details=rows.map(row=>[...row,...dates.flatMap(i=>{
    const v=row[i] as Date & {source:string};
    return [v instanceof Date?v.source:"",...(fa?[v instanceof Date?new Intl.DateTimeFormat("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran"}).format(v):""]:[])];
  })]);
  put("xl/worksheets/sheet2.xml",sheet([[...headers,...extra],...details]));
  const parts=["workbook","styles","worksheets/sheet1","worksheets/sheet2"];
  put("[Content_Types].xml",'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+parts.map((p,i)=>'<Override PartName="/xl/'+p+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+["sheet.main","styles","worksheet","worksheet"][i]+'+xml"/>').join("")+'</Types>');
  const relationships=(paths:string[],types:string[])=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+paths.map((path,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+types[i]+'" Target="'+path+'.xml"/>').join("")+'</Relationships>';
  put("_rels/.rels",relationships(["xl/workbook"],["officeDocument"]));
  put("xl/_rels/workbook.xml.rels",relationships(parts.slice(1),["styles","worksheet","worksheet"]));
  put("xl/workbook.xml",'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="'+t("خلاصه","Summary")+'" sheetId="1" r:id="rId2"/><sheet name="'+t("جزئیات","Details")+'" sheetId="2" r:id="rId3"/></sheets></workbook>');
  put("xl/styles.xml",'<styleSheet xmlns="'+ns+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Tahoma"/></font><font><b/><color rgb="FFFFFFFF"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+["FF16365C","FFEAF4FD"].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="'+c+'"/></patternFill></fill>').join("")+'</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">'+[0,0,0,3,164,0,3,164].map((fmt,i)=>'<xf xfId="0" fontId="'+Number(i===1)+'" fillId="'+(i===1?2:i>=5?3:0)+'" numFmtId="'+fmt+'" borderId="0" applyNumberFormat="1" applyFill="1" applyFont="1"/>').join("")+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  if(plots.length){
    const append=(file:string,end:string,body:string)=>put(file,new TextDecoder().decode(files[file]).replace(end,body+end));
    append("xl/worksheets/sheet1.xml","</worksheet>",'<drawing xmlns:r="'+rel+'" r:id="rId1"/>');
    put("xl/worksheets/_rels/sheet1.xml.rels",relationships(["../drawings/drawing1"],["drawing"]));
    put("xl/drawings/_rels/drawing1.xml.rels",relationships(plots.map((_,i)=>"../charts/chart"+(i+1)),plots.map(()=>"chart")));
    const chartNS="http://schemas.openxmlformats.org/drawingml/2006/chart";
    const drawNS="http://schemas.openxmlformats.org/drawingml/2006/main";
    const override=(part:string,type:string)=>append("[Content_Types].xml","</Types>",'<Override PartName="/xl/'+part+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing'+type+'+xml"/>');
    override("drawings/drawing1","");
    const anchors=plots.map(({name,start,end,line},i)=>{
      const id=i+1,part="charts/chart"+id;
      override(part,"ml.chart");
      const range=(col:string)=>"'"+t("خلاصه","Summary")+"'!$"+col+"$"+start+":$"+col+"$"+end;
      const unit=amount==null?t("تعداد","Count"):t("تومان","Toman");
      const heading=(v:string)=>'<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr sz="1100" b="1"/><a:t>'+xml(v)+'</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>';
      const points=summary.slice(start-1,end).map(([label],k)=>{
        const color=line?(Number(summary[start-1+k][1])<0?"EA8500":"059669"):/^(Paid|Credits|پرداخت شده|ورودی)$/.test(String(label))?"059669":/^(Overdue|معوقه)$/.test(String(label))?"DC2626":/^(Cancelled|لغو شده)$/.test(String(label))?"64748B":/^(Unpaid|Debits|پرداخت نشده|خروجی)$/.test(String(label))?"EA8500":["2563EB","0891B2","7C3AED","0D9488"][k%4];
        return '<c:dPt><c:idx val="'+k+'"/><c:invertIfNegative val="0"/><c:spPr><a:solidFill><a:srgbClr val="'+color+'"/></a:solidFill></c:spPr></c:dPt>';
      }).join("");
      const kind="barChart";
      const axes=["catAx","valAx"].map((axis,j)=>'<c:'+axis+'><c:axId val="'+(j+1)+'"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="'+(j?"l":"b")+'"/>'+(j?'<c:majorGridlines><c:spPr><a:ln w="6000"><a:solidFill><a:srgbClr val="DDE6F0"/></a:solidFill></a:ln></c:spPr></c:majorGridlines>'+heading(unit):line?heading(t("تاریخ","Date")):"")+'<c:tickLblPos val="low"/><c:crossAx val="'+(2-j)+'"/>'+(j&&amount==null?'<c:majorUnit val="1"/>':'')+'</c:'+axis+'>').join("");
      put("xl/"+part+".xml",'<c:chartSpace xmlns:c="'+chartNS+'" xmlns:a="'+drawNS+'"><c:chart>'+heading(name)+'<c:plotArea><c:'+kind+'>'+('<c:barDir val="col"/><c:grouping val="clustered"/>')+'<c:ser><c:idx val="0"/><c:order val="0"/><c:tx><c:v>'+xml(name)+'</c:v></c:tx><c:invertIfNegative val="0"/>'+points+'<c:cat><c:strRef><c:f>'+range("A")+'</c:f></c:strRef></c:cat><c:val><c:numRef><c:f>'+range("B")+'</c:f></c:numRef></c:val></c:ser><c:dLbls><c:numFmt formatCode="#,##0" sourceLinked="0"/><c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls><c:axId val="1"/><c:axId val="2"/></c:'+kind+'>'+axes+'</c:plotArea></c:chart></c:chartSpace>');
      return '<xdr:oneCellAnchor><xdr:from><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>'+i*16+'</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="5300000" cy="2880000"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+id+'" name="Chart '+id+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm/><a:graphic><a:graphicData uri="'+chartNS+'"><c:chart r:id="rId'+id+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>';
    });
    put("xl/drawings/drawing1.xml",'<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="'+drawNS+'" xmlns:c="'+chartNS+'" xmlns:r="'+rel+'">'+anchors.join("")+'</xdr:wsDr>');
  }
  return zipSync(files);
}
export function exportWorkbook(report:Report){
  const url=URL.createObjectURL(new Blob([new Uint8Array(workbook(report))],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
  const link=document.createElement("a");
  link.href=url;link.download=report.title+".xlsx";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),5000);
}
