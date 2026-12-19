import {normalizeDigits} from "./localized-number";

export function fundingDigits(input:string){
  const value=normalizeDigits(input.trim());
  if(!/^[0-9,]*$/.test(value))return null;
  const digits=value.replace(/,/g,"").replace(/^0+(?=\d)/,"");
  if(digits.length>12||Number(digits)>100000000000)return null;
  return digits;
}

export function fundingWords(value:number,fa:boolean){
  if(!Number.isSafeInteger(value)||value<1||value>100000000000)return "";
  const ones=(fa?"صفر یک دو سه چهار پنج شش هفت هشت نه ده یازده دوازده سیزده چهارده پانزده شانزده هفده هجده نوزده":"zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen").split(" ");
  const tens=(fa?"_ _ بیست سی چهل پنجاه شصت هفتاد هشتاد نود":"_ _ twenty thirty forty fifty sixty seventy eighty ninety").split(" ");
  const hundreds="صفر صد دویست سیصد چهارصد پانصد ششصد هفتصد هشتصد نهصد".split(" ");
  const scale=fa?["","هزار","میلیون","میلیارد"]:["","thousand","million","billion"];
  const groups:string[]=[];
  for(let i=0;value;i++,value=Math.floor(value/1000)){
    const block=value%1000;
    if(!block)continue;
    const h=Math.floor(block/100),rest=block%100,parts:string[]=[];
    if(h)parts.push(fa?hundreds[h]:ones[h]+" hundred");
    if(rest>=20)parts.push(tens[Math.floor(rest/10)]);
    if(rest%10 || (rest && rest<20))parts.push(ones[rest<20?rest:rest%10]);
    groups.unshift((parts.join(fa?" و ":" ")+" "+scale[i]).trim());
  }
  return groups.join(fa?" و ":" ")+(fa?" تومان":" Toman");
}
