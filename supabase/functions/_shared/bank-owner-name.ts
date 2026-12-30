// Input syntax only. Verified ownership is still required by panel_bank_request_v1.
export function validBankOwner(value:unknown,lang?:string):value is string {
  if(typeof value!=="string"||value.length>150||/[\p{Cc}]/u.test(value))return false;
  if(!formScript(value,lang))return false;
  const name=value.replace(/^ +| +$/g,"");
  return /^\p{L}[\p{L}\p{M}]*(?:(?: +|[-'’\u200c])\p{L}[\p{L}\p{M}]*)*$/u.test(name)
    && [...name].filter(c=>/\p{L}/u.test(c)).length>=2
    && [...name].every(c=>! /\p{L}/u.test(c)||/[\p{Script=Arabic}\p{Script=Latin}]/u.test(c));
}

// Legal names are reviewed against documents separately. Digits are allowed.
export function validCompanyName(value:unknown,lang?:string):value is string {
  return typeof value==="string" && value.length<=150 && formScript(value,lang) && /\p{L}/u.test(value)
    && /^[\p{L}\p{M}\p{N} ،,.'&’()\u200c+/-]+$/u.test(value);
}


export function formScript(text:string,lang?:string){
  if(lang!==undefined&&lang!=="fa"&&lang!=="en")return false;
  const script=lang==="fa"?/\p{Script=Arabic}/u:lang==="en"?/\p{Script=Latin}/u:null;
  return !script||[...text].every(c=>! /\p{L}/u.test(c)||script.test(c));
}
export function formEdit(value:string,fa:boolean,key:string){
  const alphabet=fa?/^(?:[آ-غف-يیگکچپژۀؤئءأإ]|\u200c|[\u064b-\u0652])$/u:/^\p{Script=Latin}$/u;
  const extra=key==="address"?/^[.,،()/+:؛#]$/:key==="company"?/^[.,،()/+&]$/:null;
  return [...value].filter(c=>alphabet.test(c)||/^[- '’]$/.test(c)||(key!=="name"&&(/[0-9۰-۹]/.test(c)||extra?.test(c)))).join("");
}
