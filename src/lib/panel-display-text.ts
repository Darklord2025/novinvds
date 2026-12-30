// Preserve technical tokens and original characters outside the user's edit.
export function displayText(raw:string,fa:boolean){
  return raw.replace(/(?:https?:\/\/|www\.)\S+|[\w.+-]+@[\w.-]+|\b[\w-]+(?:\.[\w-]+)+\b|\b[A-Za-z]+[-_:][\w-]+|[0-9۰-۹٠-٩]/g,token=>{
    if(token.length!==1)return token;
    const digit=token.charCodeAt(0)&15;
    return fa?"۰۱۲۳۴۵۶۷۸۹"[digit]:String(digit);
  });
}

export function textEdit(raw:string,fa:boolean,input:HTMLInputElement|HTMLTextAreaElement){
  const before=displayText(raw,fa), after=input.value;
  const start=input.selectionStart,end=input.selectionEnd;
  let left=0,right=0;
  while(left<Math.min(before.length,after.length,start??after.length)&&before[left]===after[left])left++;
  while(right<Math.min(before.length,after.length)-left&&before.at(-1-right)===after.at(-1-right))right++;
  if(start!==null&&end!==null)queueMicrotask(()=>{
    if(document.activeElement===input&&input.value.length===after.length)input.setSelectionRange(start,end);
  });
  return raw.slice(0,left)+after.slice(left,after.length-right)+raw.slice(raw.length-right);
}

// Transliteration is one-to-one, so both selection offsets stay valid.
export function searchEdit(input:HTMLInputElement,format?:(raw:string)=>string){
  const {selectionStart:start,selectionEnd:end}=input;
  const raw=input.value.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)&15));
  if(format && start!==null && end!==null){
    const shown=format(raw);
    if(shown!==input.value){
      input.value=shown;
      input.setSelectionRange(start,end);
    }
    return raw;
  }
  if(start!==null&&end!==null)queueMicrotask(()=>{
    if(document.activeElement===input&&input.value.length===raw.length)input.setSelectionRange(start,end);
  });
  return raw;
}
